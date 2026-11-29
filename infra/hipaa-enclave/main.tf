provider "aws" {
  region = var.aws_region

  default_tags {
    tags = {
      Project     = "grace"
      Environment = var.environment
      Zone        = "zone-1-hipaa-phi-enclave"
      Compliance  = "hipaa-baa-aws-artifact"
      ManagedBy   = "opentofu"
    }
  }
}

provider "aws" {
  alias  = "compliance"
  region = var.aws_region

  assume_role {
    role_arn     = var.compliance_account_role_arn
    session_name = "grace-hipaa-compliance-enclave"
  }

  default_tags {
    tags = {
      Project     = "grace"
      Environment = var.environment
      Zone        = "zone-1-compliance-worm-archive"
      Compliance  = "hipaa-6yr-worm"
      ManagedBy   = "opentofu"
    }
  }
}

provider "cloudflare" {}

locals {
  name_prefix   = "grace-${var.environment}-phi"
  az_count      = length(var.availability_zones)
  app_subdomain = var.environment == "prod" ? "app" : "app-${var.environment}"
  api_subdomain = var.environment == "prod" ? "api" : "api-${var.environment}"
  rtc_subdomain = var.environment == "prod" ? "rtc" : "rtc-${var.environment}"
}

data "aws_caller_identity" "enclave" {}

data "aws_caller_identity" "compliance" {
  provider = aws.compliance
}

data "aws_region" "current" {}

resource "aws_vpc" "phi_enclave" {
  cidr_block           = var.vpc_cidr
  enable_dns_hostnames = true
  enable_dns_support   = true

  tags = {
    Name = "${local.name_prefix}-vpc"
  }
}

resource "aws_default_security_group" "phi_enclave_default" {
  vpc_id = aws_vpc.phi_enclave.id

  tags = {
    Name = "${local.name_prefix}-default-deny-sg"
  }
}

resource "aws_internet_gateway" "phi_enclave" {
  vpc_id = aws_vpc.phi_enclave.id

  tags = {
    Name = "${local.name_prefix}-igw"
  }
}

resource "aws_subnet" "public" {
  count                   = local.az_count
  vpc_id                  = aws_vpc.phi_enclave.id
  cidr_block              = cidrsubnet(var.vpc_cidr, 8, count.index)
  availability_zone       = var.availability_zones[count.index]
  map_public_ip_on_launch = false

  tags = {
    Name = "${local.name_prefix}-public-${var.availability_zones[count.index]}"
    Tier = "public-edge-lb"
  }
}

resource "aws_subnet" "private_app" {
  count                   = local.az_count
  vpc_id                  = aws_vpc.phi_enclave.id
  cidr_block              = cidrsubnet(var.vpc_cidr, 8, 10 + count.index)
  availability_zone       = var.availability_zones[count.index]
  map_public_ip_on_launch = false

  tags = {
    Name = "${local.name_prefix}-private-app-${var.availability_zones[count.index]}"
    Tier = "private-compute"
  }
}

resource "aws_subnet" "isolated_db" {
  count                   = local.az_count
  vpc_id                  = aws_vpc.phi_enclave.id
  cidr_block              = cidrsubnet(var.vpc_cidr, 8, 20 + count.index)
  availability_zone       = var.availability_zones[count.index]
  map_public_ip_on_launch = false

  tags = {
    Name = "${local.name_prefix}-isolated-db-${var.availability_zones[count.index]}"
    Tier = "isolated-data"
  }
}

resource "aws_eip" "nat" {
  count  = local.az_count
  domain = "vpc"

  tags = {
    Name = "${local.name_prefix}-nat-eip-${var.availability_zones[count.index]}"
  }
}

resource "aws_nat_gateway" "phi_enclave" {
  count         = local.az_count
  allocation_id = aws_eip.nat[count.index].id
  subnet_id     = aws_subnet.public[count.index].id

  tags = {
    Name = "${local.name_prefix}-nat-${var.availability_zones[count.index]}"
  }

  depends_on = [aws_internet_gateway.phi_enclave]
}

resource "aws_route_table" "public" {
  vpc_id = aws_vpc.phi_enclave.id

  route {
    cidr_block = "0.0.0.0/0"
    gateway_id = aws_internet_gateway.phi_enclave.id
  }

  tags = {
    Name = "${local.name_prefix}-public-rt"
  }
}

resource "aws_route_table_association" "public" {
  count          = local.az_count
  subnet_id      = aws_subnet.public[count.index].id
  route_table_id = aws_route_table.public.id
}

resource "aws_route_table" "private_app" {
  count  = local.az_count
  vpc_id = aws_vpc.phi_enclave.id

  route {
    cidr_block     = "0.0.0.0/0"
    nat_gateway_id = aws_nat_gateway.phi_enclave[count.index].id
  }

  tags = {
    Name = "${local.name_prefix}-private-app-rt-${var.availability_zones[count.index]}"
  }
}

resource "aws_route_table_association" "private_app" {
  count          = local.az_count
  subnet_id      = aws_subnet.private_app[count.index].id
  route_table_id = aws_route_table.private_app[count.index].id
}

resource "aws_route_table" "isolated_db" {
  vpc_id = aws_vpc.phi_enclave.id

  tags = {
    Name = "${local.name_prefix}-isolated-db-rt"
  }
}

resource "aws_route_table_association" "isolated_db" {
  count          = local.az_count
  subnet_id      = aws_subnet.isolated_db[count.index].id
  route_table_id = aws_route_table.isolated_db.id
}

data "aws_iam_policy_document" "kms_enclave_logs" {
  statement {
    sid       = "EnableEnclaveAccountAdmin"
    actions   = ["kms:*"]
    resources = ["*"]

    principals {
      type        = "AWS"
      identifiers = ["arn:aws:iam::${data.aws_caller_identity.enclave.account_id}:root"]
    }
  }

  statement {
    sid = "AllowCloudWatchLogsEncryption"
    actions = [
      "kms:Encrypt*",
      "kms:Decrypt*",
      "kms:ReEncrypt*",
      "kms:GenerateDataKey*",
      "kms:Describe*"
    ]
    resources = ["*"]

    principals {
      type        = "Service"
      identifiers = ["logs.${data.aws_region.current.name}.amazonaws.com"]
    }

    condition {
      test     = "ArnLike"
      variable = "kms:EncryptionContext:aws:logs:arn"
      values   = ["arn:aws:logs:${data.aws_region.current.name}:${data.aws_caller_identity.enclave.account_id}:log-group:/grace/${var.environment}/*"]
    }
  }
}

resource "aws_kms_key" "enclave_logs" {
  description             = "HIPAA enclave CMK for CloudWatch VPC Flow Logs and Bedrock metadata logs"
  deletion_window_in_days = 30
  enable_key_rotation     = true
  policy                  = data.aws_iam_policy_document.kms_enclave_logs.json

  tags = {
    GraceKeyScope = "enclave-infrastructure"
  }
}

resource "aws_kms_alias" "enclave_logs" {
  name          = "alias/${local.name_prefix}-logs"
  target_key_id = aws_kms_key.enclave_logs.key_id
}

resource "aws_cloudwatch_log_group" "vpc_flow_logs" {
  name              = "/grace/${var.environment}/vpc-flow-logs"
  retention_in_days = 365
  kms_key_id        = aws_kms_key.enclave_logs.arn
}

data "aws_iam_policy_document" "vpc_flow_logs_assume" {
  statement {
    actions = ["sts:AssumeRole"]

    principals {
      type        = "Service"
      identifiers = ["vpc-flow-logs.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "vpc_flow_logs" {
  name               = "${local.name_prefix}-vpc-flow-logs"
  assume_role_policy = data.aws_iam_policy_document.vpc_flow_logs_assume.json
}

data "aws_iam_policy_document" "vpc_flow_logs_write" {
  statement {
    actions = [
      "logs:CreateLogStream",
      "logs:PutLogEvents",
      "logs:DescribeLogGroups",
      "logs:DescribeLogStreams"
    ]
    resources = ["${aws_cloudwatch_log_group.vpc_flow_logs.arn}:*"]
  }
}

resource "aws_iam_role_policy" "vpc_flow_logs" {
  name   = "${local.name_prefix}-vpc-flow-logs-write"
  role   = aws_iam_role.vpc_flow_logs.id
  policy = data.aws_iam_policy_document.vpc_flow_logs_write.json
}

resource "aws_flow_log" "phi_enclave" {
  vpc_id               = aws_vpc.phi_enclave.id
  traffic_type         = "ALL"
  log_destination_type = "cloud-watch-logs"
  log_destination      = aws_cloudwatch_log_group.vpc_flow_logs.arn
  iam_role_arn         = aws_iam_role.vpc_flow_logs.arn
}

data "aws_iam_policy_document" "kms_phi_data" {
  statement {
    sid       = "EnableEnclaveAccountAdmin"
    actions   = ["kms:*"]
    resources = ["*"]

    principals {
      type        = "AWS"
      identifiers = ["arn:aws:iam::${data.aws_caller_identity.enclave.account_id}:root"]
    }
  }

  statement {
    sid = "AllowRdsAndSecretsManagerViaService"
    actions = [
      "kms:Encrypt",
      "kms:Decrypt",
      "kms:ReEncrypt*",
      "kms:GenerateDataKey*",
      "kms:CreateGrant",
      "kms:DescribeKey"
    ]
    resources = ["*"]

    principals {
      type        = "AWS"
      identifiers = ["*"]
    }

    condition {
      test     = "StringEquals"
      variable = "kms:CallerAccount"
      values   = [data.aws_caller_identity.enclave.account_id]
    }

    condition {
      test     = "StringEquals"
      variable = "kms:ViaService"
      values = [
        "rds.${data.aws_region.current.name}.amazonaws.com",
        "secretsmanager.${data.aws_region.current.name}.amazonaws.com"
      ]
    }
  }
}

resource "aws_kms_key" "phi_data" {
  description             = "HIPAA enclave CMK for Multi-AZ RDS PostgreSQL, Secrets Manager, and H-DEK envelope wrapping"
  deletion_window_in_days = 30
  enable_key_rotation     = true
  policy                  = data.aws_iam_policy_document.kms_phi_data.json

  tags = {
    GraceKeyScope = "enclave-infrastructure"
  }
}

resource "aws_kms_alias" "phi_data" {
  name          = "alias/${local.name_prefix}-data"
  target_key_id = aws_kms_key.phi_data.key_id
}

data "aws_iam_policy_document" "kms_document_vault" {
  statement {
    sid       = "EnableEnclaveAccountAdmin"
    actions   = ["kms:*"]
    resources = ["*"]

    principals {
      type        = "AWS"
      identifiers = ["arn:aws:iam::${data.aws_caller_identity.enclave.account_id}:root"]
    }
  }

  statement {
    sid = "AllowEnclaveAppHouseholdHdekEnvelope"
    actions = [
      "kms:GenerateDataKey",
      "kms:GenerateDataKeyWithoutPlaintext",
      "kms:Decrypt",
      "kms:DescribeKey"
    ]
    resources = ["*"]

    principals {
      type        = "AWS"
      identifiers = [aws_iam_role.enclave_app.arn]
    }

    condition {
      test     = "StringEquals"
      variable = "kms:EncryptionContext:env"
      values   = [var.environment]
    }

    condition {
      test     = "StringLike"
      variable = "kms:EncryptionContext:household_id"
      values   = ["*"]
    }
  }

  statement {
    sid = "AllowS3DocumentVaultCmek"
    actions = [
      "kms:Encrypt",
      "kms:Decrypt",
      "kms:ReEncrypt*",
      "kms:GenerateDataKey*",
      "kms:DescribeKey"
    ]
    resources = ["*"]

    principals {
      type        = "AWS"
      identifiers = [aws_iam_role.enclave_app.arn]
    }

    condition {
      test     = "StringEquals"
      variable = "kms:ViaService"
      values   = ["s3.${data.aws_region.current.name}.amazonaws.com"]
    }
  }
}

resource "aws_kms_key" "document_vault" {
  description             = "HIPAA enclave CMK for private S3 Document Vault CMEK and per-household H-DEK wrapping"
  deletion_window_in_days = 30
  enable_key_rotation     = true
  policy                  = data.aws_iam_policy_document.kms_document_vault.json

  tags = {
    GraceKeyScope = "enclave-infrastructure"
  }
}

resource "aws_kms_alias" "document_vault" {
  name          = "alias/${local.name_prefix}-document-vault"
  target_key_id = aws_kms_key.document_vault.key_id
}

resource "aws_kms_key" "audit_merkle_signing" {
  description              = "Asymmetric ECC_NIST_P256 key signing hourly SHA-256 audit Merkle roots before WORM archival"
  customer_master_key_spec = "ECC_NIST_P256"
  key_usage                = "SIGN_VERIFY"
  deletion_window_in_days  = 30

  tags = {
    GraceKeyScope = "enclave-infrastructure"
  }
}

resource "aws_kms_alias" "audit_merkle_signing" {
  name          = "alias/${local.name_prefix}-audit-merkle-signing"
  target_key_id = aws_kms_key.audit_merkle_signing.key_id
}

data "aws_iam_policy_document" "ecs_task_assume" {
  statement {
    actions = ["sts:AssumeRole"]

    principals {
      type        = "Service"
      identifiers = ["ecs-tasks.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "enclave_app" {
  name               = "${local.name_prefix}-app-task-role"
  assume_role_policy = data.aws_iam_policy_document.ecs_task_assume.json
}

resource "aws_iam_role" "audit_sealer" {
  name               = "${local.name_prefix}-audit-sealer-role"
  assume_role_policy = data.aws_iam_policy_document.ecs_task_assume.json
}

data "aws_iam_policy_document" "enclave_app_permissions" {
  statement {
    sid = "DocumentVaultObjectAccess"
    actions = [
      "s3:GetObject",
      "s3:PutObject",
      "s3:PutObjectTagging",
      "s3:DeleteObject"
    ]
    resources = ["${aws_s3_bucket.document_vault.arn}/*"]
  }

  statement {
    sid = "BedrockPrivateLinkInvocation"
    actions = [
      "bedrock:InvokeModel",
      "bedrock:InvokeModelWithResponseStream"
    ]
    resources = [
      "arn:aws:bedrock:${data.aws_region.current.name}::foundation-model/anthropic.*",
      "arn:aws:bedrock:${data.aws_region.current.name}::foundation-model/amazon.titan-embed-text-v2:0"
    ]
  }

  statement {
    sid = "KmsHouseholdHdekOperations"
    actions = [
      "kms:GenerateDataKey",
      "kms:GenerateDataKeyWithoutPlaintext",
      "kms:Decrypt",
      "kms:DescribeKey"
    ]
    resources = [
      aws_kms_key.phi_data.arn,
      aws_kms_key.document_vault.arn
    ]
  }

  statement {
    sid = "ReadEnclaveRuntimeSecrets"
    actions = [
      "secretsmanager:GetSecretValue",
      "secretsmanager:DescribeSecret"
    ]
    resources = [
      aws_secretsmanager_secret.enclave_runtime.arn,
      aws_db_instance.phi_postgres.master_user_secret[0].secret_arn
    ]
  }
}

resource "aws_iam_role_policy" "enclave_app" {
  name   = "${local.name_prefix}-app-least-privilege"
  role   = aws_iam_role.enclave_app.id
  policy = data.aws_iam_policy_document.enclave_app_permissions.json
}

data "aws_iam_policy_document" "audit_sealer_permissions" {
  statement {
    sid = "SignHourlyAuditMerkleRoot"
    actions = [
      "kms:Sign",
      "kms:GetPublicKey"
    ]
    resources = [aws_kms_key.audit_merkle_signing.arn]
  }

  statement {
    sid = "WriteWormAuditBatchesToComplianceAccount"
    actions = [
      "s3:PutObject",
      "s3:PutObjectRetention"
    ]
    resources = ["${aws_s3_bucket.compliance_audit_worm.arn}/*"]
  }

  statement {
    sid = "EncryptWithComplianceAuditCmk"
    actions = [
      "kms:Encrypt",
      "kms:Decrypt",
      "kms:GenerateDataKey",
      "kms:DescribeKey"
    ]
    resources = [aws_kms_key.compliance_audit.arn]

    condition {
      test     = "StringEquals"
      variable = "kms:ViaService"
      values   = ["s3.${data.aws_region.current.name}.amazonaws.com"]
    }
  }
}

resource "aws_iam_role_policy" "audit_sealer" {
  name   = "${local.name_prefix}-audit-sealer"
  role   = aws_iam_role.audit_sealer.id
  policy = data.aws_iam_policy_document.audit_sealer_permissions.json
}

resource "aws_security_group" "phi_alb" {
  name        = "${local.name_prefix}-alb-sg"
  description = "TLS 1.3 ingress boundary for direct mobile and tablet API traffic bypassing Cloudflare proxy"
  vpc_id      = aws_vpc.phi_enclave.id

  tags = {
    Name = "${local.name_prefix}-alb-sg"
  }
}

resource "aws_security_group" "phi_app" {
  name        = "${local.name_prefix}-app-sg"
  description = "Private enclave compute security group with zero public ingress"
  vpc_id      = aws_vpc.phi_enclave.id

  tags = {
    Name = "${local.name_prefix}-app-sg"
  }
}

resource "aws_security_group" "rds_postgres" {
  name        = "${local.name_prefix}-rds-sg"
  description = "Isolated Multi-AZ RDS PostgreSQL security group allowing 5432 strictly from private enclave compute"
  vpc_id      = aws_vpc.phi_enclave.id

  tags = {
    Name = "${local.name_prefix}-rds-sg"
  }
}

resource "aws_security_group" "vpc_endpoints" {
  name        = "${local.name_prefix}-vpce-sg"
  description = "PrivateLink interface endpoint security group for Bedrock, KMS, and Secrets Manager"
  vpc_id      = aws_vpc.phi_enclave.id

  tags = {
    Name = "${local.name_prefix}-vpce-sg"
  }
}

resource "aws_vpc_security_group_ingress_rule" "alb_https" {
  for_each          = toset(var.api_ingress_cidrs)
  security_group_id = aws_security_group.phi_alb.id
  description       = "Allow TLS 1.3 client traffic to api.graceforseniors.com"
  from_port         = 443
  to_port           = 443
  ip_protocol       = "tcp"
  cidr_ipv4         = each.value
}

resource "aws_vpc_security_group_egress_rule" "alb_to_app" {
  security_group_id            = aws_security_group.phi_alb.id
  description                  = "Forward authenticated TLS traffic from ALB to private enclave compute"
  from_port                    = 8443
  to_port                      = 8443
  ip_protocol                  = "tcp"
  referenced_security_group_id = aws_security_group.phi_app.id
}

resource "aws_vpc_security_group_ingress_rule" "app_from_alb" {
  security_group_id            = aws_security_group.phi_app.id
  description                  = "Accept TLS traffic strictly from the enclave ALB"
  from_port                    = 8443
  to_port                      = 8443
  ip_protocol                  = "tcp"
  referenced_security_group_id = aws_security_group.phi_alb.id
}

resource "aws_vpc_security_group_egress_rule" "app_to_rds" {
  security_group_id            = aws_security_group.phi_app.id
  description                  = "Connect over forced-SSL PostgreSQL 5432 to isolated RDS"
  from_port                    = 5432
  to_port                      = 5432
  ip_protocol                  = "tcp"
  referenced_security_group_id = aws_security_group.rds_postgres.id
}

resource "aws_vpc_security_group_egress_rule" "app_to_vpc_endpoints" {
  security_group_id            = aws_security_group.phi_app.id
  description                  = "Reach Bedrock, KMS, and Secrets Manager strictly over PrivateLink"
  from_port                    = 443
  to_port                      = 443
  ip_protocol                  = "tcp"
  referenced_security_group_id = aws_security_group.vpc_endpoints.id
}

resource "aws_vpc_security_group_egress_rule" "app_to_s3_gateway" {
  security_group_id = aws_security_group.phi_app.id
  description       = "Reach private S3 Document Vault and Compliance WORM endpoints over HTTPS"
  from_port         = 443
  to_port           = 443
  ip_protocol       = "tcp"
  prefix_list_id    = aws_vpc_endpoint.s3.prefix_list_id
}

resource "aws_vpc_security_group_egress_rule" "app_https_nat_egress" {
  for_each          = toset(var.baa_egress_cidrs)
  security_group_id = aws_security_group.phi_app.id
  description       = "Allow outbound TLS 443 via private NAT gateways to explicitly allowlisted executed-BAA Telnyx, LiveKit, and scrubbed Zone-2 APIs"
  from_port         = 443
  to_port           = 443
  ip_protocol       = "tcp"
  cidr_ipv4         = each.value
}

resource "aws_vpc_security_group_ingress_rule" "rds_from_app" {
  security_group_id            = aws_security_group.rds_postgres.id
  description                  = "Permit PostgreSQL 5432 strictly from private enclave compute"
  from_port                    = 5432
  to_port                      = 5432
  ip_protocol                  = "tcp"
  referenced_security_group_id = aws_security_group.phi_app.id
}

resource "aws_vpc_security_group_ingress_rule" "vpce_from_app" {
  security_group_id            = aws_security_group.vpc_endpoints.id
  description                  = "Permit HTTPS 443 to Bedrock, KMS, and Secrets Manager endpoints strictly from private enclave compute"
  from_port                    = 443
  to_port                      = 443
  ip_protocol                  = "tcp"
  referenced_security_group_id = aws_security_group.phi_app.id
}

resource "aws_vpc_endpoint" "s3" {
  vpc_id            = aws_vpc.phi_enclave.id
  service_name      = "com.amazonaws.${data.aws_region.current.name}.s3"
  vpc_endpoint_type = "Gateway"
  route_table_ids   = aws_route_table.private_app[*].id

  tags = {
    Name = "${local.name_prefix}-s3-gateway-vpce"
  }
}

resource "aws_vpc_endpoint" "bedrock_runtime" {
  vpc_id              = aws_vpc.phi_enclave.id
  service_name        = "com.amazonaws.${data.aws_region.current.name}.bedrock-runtime"
  vpc_endpoint_type   = "Interface"
  subnet_ids          = aws_subnet.private_app[*].id
  security_group_ids  = [aws_security_group.vpc_endpoints.id]
  private_dns_enabled = true

  tags = {
    Name = "${local.name_prefix}-bedrock-runtime-privatelink"
  }
}

resource "aws_vpc_endpoint" "bedrock" {
  vpc_id              = aws_vpc.phi_enclave.id
  service_name        = "com.amazonaws.${data.aws_region.current.name}.bedrock"
  vpc_endpoint_type   = "Interface"
  subnet_ids          = aws_subnet.private_app[*].id
  security_group_ids  = [aws_security_group.vpc_endpoints.id]
  private_dns_enabled = true

  tags = {
    Name = "${local.name_prefix}-bedrock-control-privatelink"
  }
}

resource "aws_vpc_endpoint" "kms" {
  vpc_id              = aws_vpc.phi_enclave.id
  service_name        = "com.amazonaws.${data.aws_region.current.name}.kms"
  vpc_endpoint_type   = "Interface"
  subnet_ids          = aws_subnet.private_app[*].id
  security_group_ids  = [aws_security_group.vpc_endpoints.id]
  private_dns_enabled = true

  tags = {
    Name = "${local.name_prefix}-kms-privatelink"
  }
}

resource "aws_vpc_endpoint" "secretsmanager" {
  vpc_id              = aws_vpc.phi_enclave.id
  service_name        = "com.amazonaws.${data.aws_region.current.name}.secretsmanager"
  vpc_endpoint_type   = "Interface"
  subnet_ids          = aws_subnet.private_app[*].id
  security_group_ids  = [aws_security_group.vpc_endpoints.id]
  private_dns_enabled = true

  tags = {
    Name = "${local.name_prefix}-secretsmanager-privatelink"
  }
}

resource "aws_cloudwatch_log_group" "bedrock_invocation_metadata" {
  name              = "/grace/${var.environment}/bedrock-invocation-metadata"
  retention_in_days = 365
  kms_key_id        = aws_kms_key.enclave_logs.arn
}

data "aws_iam_policy_document" "bedrock_logging_assume" {
  statement {
    actions = ["sts:AssumeRole"]

    principals {
      type        = "Service"
      identifiers = ["bedrock.amazonaws.com"]
    }

    condition {
      test     = "StringEquals"
      variable = "aws:SourceAccount"
      values   = [data.aws_caller_identity.enclave.account_id]
    }
  }
}

resource "aws_iam_role" "bedrock_logging" {
  name               = "${local.name_prefix}-bedrock-logging"
  assume_role_policy = data.aws_iam_policy_document.bedrock_logging_assume.json
}

data "aws_iam_policy_document" "bedrock_logging_write" {
  statement {
    actions = [
      "logs:CreateLogStream",
      "logs:PutLogEvents"
    ]
    resources = ["${aws_cloudwatch_log_group.bedrock_invocation_metadata.arn}:*"]
  }
}

resource "aws_iam_role_policy" "bedrock_logging" {
  name   = "${local.name_prefix}-bedrock-logging-write"
  role   = aws_iam_role.bedrock_logging.id
  policy = data.aws_iam_policy_document.bedrock_logging_write.json
}

resource "aws_bedrock_model_invocation_logging_configuration" "zdr_metadata_only" {
  logging_config {
    text_data_delivery_enabled      = false
    image_data_delivery_enabled     = false
    embedding_data_delivery_enabled = false

    cloudwatch_config {
      log_group_name = aws_cloudwatch_log_group.bedrock_invocation_metadata.name
      role_arn       = aws_iam_role.bedrock_logging.arn
    }
  }
}

resource "aws_db_subnet_group" "phi_postgres" {
  name        = "${local.name_prefix}-postgres-subnets"
  description = "Isolated Multi-AZ subnets for Grace HIPAA PostgreSQL"
  subnet_ids  = aws_subnet.isolated_db[*].id
}

resource "aws_db_parameter_group" "phi_postgres" {
  name        = "${local.name_prefix}-postgres16-hipaa"
  family      = "postgres16"
  description = "HIPAA RDS PostgreSQL parameter group enforcing TLS, pgAudit without PHI parameters, and pg_stat_statements"

  parameter {
    name  = "rds.force_ssl"
    value = "1"
  }

  parameter {
    name         = "shared_preload_libraries"
    value        = "pgaudit,pg_stat_statements"
    apply_method = "pending-reboot"
  }

  parameter {
    name  = "pgaudit.log"
    value = "ddl,role,read,write,misc_set"
  }

  parameter {
    name  = "pgaudit.log_parameter"
    value = "0"
  }

  parameter {
    name  = "pgaudit.role"
    value = "rds_pgaudit"
  }

  parameter {
    name  = "log_connections"
    value = "1"
  }

  parameter {
    name  = "log_disconnections"
    value = "1"
  }

  parameter {
    name  = "log_min_duration_statement"
    value = "1000"
  }

  parameter {
    name  = "log_parameter_max_length"
    value = "0"
  }
}

data "aws_iam_policy_document" "rds_monitoring_assume" {
  statement {
    actions = ["sts:AssumeRole"]

    principals {
      type        = "Service"
      identifiers = ["monitoring.rds.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "rds_enhanced_monitoring" {
  name               = "${local.name_prefix}-rds-monitoring"
  assume_role_policy = data.aws_iam_policy_document.rds_monitoring_assume.json
}

resource "aws_iam_role_policy_attachment" "rds_enhanced_monitoring" {
  role       = aws_iam_role.rds_enhanced_monitoring.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AmazonRDSEnhancedMonitoringRole"
}

resource "aws_db_instance" "phi_postgres" {
  identifier                            = "${local.name_prefix}-postgres"
  engine                                = "postgres"
  engine_version                        = var.rds_engine_version
  instance_class                        = var.rds_instance_class
  allocated_storage                     = var.rds_allocated_storage_gb
  max_allocated_storage                 = var.rds_max_allocated_storage_gb
  storage_type                          = "gp3"
  storage_encrypted                     = true
  kms_key_id                            = aws_kms_key.phi_data.arn
  db_name                               = var.rds_database_name
  username                              = var.rds_master_username
  manage_master_user_password           = true
  master_user_secret_kms_key_id         = aws_kms_key.phi_data.arn
  iam_database_authentication_enabled   = true
  multi_az                              = true
  publicly_accessible                   = false
  db_subnet_group_name                  = aws_db_subnet_group.phi_postgres.name
  vpc_security_group_ids                = [aws_security_group.rds_postgres.id]
  parameter_group_name                  = aws_db_parameter_group.phi_postgres.name
  backup_retention_period               = 35
  backup_window                         = "03:00-04:00"
  maintenance_window                    = "sun:04:30-sun:05:30"
  copy_tags_to_snapshot                 = true
  deletion_protection                   = true
  skip_final_snapshot                   = false
  final_snapshot_identifier             = "${local.name_prefix}-postgres-final"
  auto_minor_version_upgrade            = true
  performance_insights_enabled          = true
  performance_insights_kms_key_id       = aws_kms_key.phi_data.arn
  performance_insights_retention_period = 731
  enabled_cloudwatch_logs_exports       = ["postgresql", "upgrade"]
  monitoring_interval                   = 60
  monitoring_role_arn                   = aws_iam_role.rds_enhanced_monitoring.arn
}

resource "aws_s3_bucket" "document_vault_access_logs" {
  bucket = "${local.name_prefix}-doc-vault-logs-${data.aws_caller_identity.enclave.account_id}"
}

resource "aws_s3_bucket_ownership_controls" "document_vault_access_logs" {
  bucket = aws_s3_bucket.document_vault_access_logs.id

  rule {
    object_ownership = "BucketOwnerEnforced"
  }
}

resource "aws_s3_bucket_public_access_block" "document_vault_access_logs" {
  bucket                  = aws_s3_bucket.document_vault_access_logs.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_versioning" "document_vault_access_logs" {
  bucket = aws_s3_bucket.document_vault_access_logs.id

  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "document_vault_access_logs" {
  bucket = aws_s3_bucket.document_vault_access_logs.id

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

data "aws_iam_policy_document" "document_vault_access_logs_policy" {
  statement {
    sid     = "AllowS3ServerAccessLogging"
    actions = ["s3:PutObject"]
    resources = [
      "${aws_s3_bucket.document_vault_access_logs.arn}/document-vault/*"
    ]

    principals {
      type        = "Service"
      identifiers = ["logging.s3.amazonaws.com"]
    }

    condition {
      test     = "StringEquals"
      variable = "aws:SourceAccount"
      values   = [data.aws_caller_identity.enclave.account_id]
    }

    condition {
      test     = "ArnLike"
      variable = "aws:SourceArn"
      values   = [aws_s3_bucket.document_vault.arn]
    }
  }

  statement {
    sid       = "DenyInsecureTransport"
    effect    = "Deny"
    actions   = ["s3:*"]
    resources = [aws_s3_bucket.document_vault_access_logs.arn, "${aws_s3_bucket.document_vault_access_logs.arn}/*"]

    principals {
      type        = "*"
      identifiers = ["*"]
    }

    condition {
      test     = "Bool"
      variable = "aws:SecureTransport"
      values   = ["false"]
    }
  }
}

resource "aws_s3_bucket_policy" "document_vault_access_logs" {
  bucket = aws_s3_bucket.document_vault_access_logs.id
  policy = data.aws_iam_policy_document.document_vault_access_logs_policy.json
}

resource "aws_s3_bucket_lifecycle_configuration" "document_vault_access_logs" {
  bucket = aws_s3_bucket.document_vault_access_logs.id

  rule {
    id     = "expire-access-logs"
    status = "Enabled"

    filter {}

    expiration {
      days = 365
    }

    noncurrent_version_expiration {
      noncurrent_days = 90
    }

    abort_incomplete_multipart_upload {
      days_after_initiation = 7
    }
  }
}

resource "aws_s3_bucket" "document_vault" {
  bucket = "${local.name_prefix}-document-vault-${data.aws_caller_identity.enclave.account_id}"
}

resource "aws_s3_bucket_ownership_controls" "document_vault" {
  bucket = aws_s3_bucket.document_vault.id

  rule {
    object_ownership = "BucketOwnerEnforced"
  }
}

resource "aws_s3_bucket_public_access_block" "document_vault" {
  bucket                  = aws_s3_bucket.document_vault.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_versioning" "document_vault" {
  bucket = aws_s3_bucket.document_vault.id

  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "document_vault" {
  bucket = aws_s3_bucket.document_vault.id

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm     = "aws:kms"
      kms_master_key_id = aws_kms_key.document_vault.arn
    }
    bucket_key_enabled = true
  }
}

resource "aws_s3_bucket_logging" "document_vault" {
  bucket        = aws_s3_bucket.document_vault.id
  target_bucket = aws_s3_bucket.document_vault_access_logs.id
  target_prefix = "document-vault/"
}

resource "aws_s3_bucket_lifecycle_configuration" "document_vault" {
  bucket = aws_s3_bucket.document_vault.id

  rule {
    id     = "abort-incomplete-multipart-uploads"
    status = "Enabled"

    filter {}

    noncurrent_version_expiration {
      noncurrent_days = 90
    }

    abort_incomplete_multipart_upload {
      days_after_initiation = 7
    }
  }
}

data "aws_iam_policy_document" "document_vault_policy" {
  statement {
    sid       = "DenyInsecureTransport"
    effect    = "Deny"
    actions   = ["s3:*"]
    resources = [aws_s3_bucket.document_vault.arn, "${aws_s3_bucket.document_vault.arn}/*"]

    principals {
      type        = "*"
      identifiers = ["*"]
    }

    condition {
      test     = "Bool"
      variable = "aws:SecureTransport"
      values   = ["false"]
    }
  }

  statement {
    sid       = "DenyUnencryptedUploads"
    effect    = "Deny"
    actions   = ["s3:PutObject"]
    resources = ["${aws_s3_bucket.document_vault.arn}/*"]

    principals {
      type        = "*"
      identifiers = ["*"]
    }

    condition {
      test     = "StringNotEquals"
      variable = "s3:x-amz-server-side-encryption"
      values   = ["aws:kms"]
    }
  }

  statement {
    sid       = "DenyWrongKmsCmk"
    effect    = "Deny"
    actions   = ["s3:PutObject"]
    resources = ["${aws_s3_bucket.document_vault.arn}/*"]

    principals {
      type        = "*"
      identifiers = ["*"]
    }

    condition {
      test     = "StringNotEquals"
      variable = "s3:x-amz-server-side-encryption-aws-kms-key-id"
      values   = [aws_kms_key.document_vault.arn]
    }
  }

  statement {
    sid       = "RequireHdekEnvelopeEncryptionTags"
    effect    = "Deny"
    actions   = ["s3:PutObject"]
    resources = ["${aws_s3_bucket.document_vault.arn}/*"]

    principals {
      type        = "*"
      identifiers = ["*"]
    }

    condition {
      test     = "Null"
      variable = "s3:RequestObjectTag/hdek-key-id"
      values   = ["true"]
    }
  }
}

resource "aws_s3_bucket_policy" "document_vault" {
  bucket = aws_s3_bucket.document_vault.id
  policy = data.aws_iam_policy_document.document_vault_policy.json
}

data "aws_iam_policy_document" "kms_compliance_audit" {
  provider = aws.compliance

  statement {
    sid       = "EnableComplianceAccountAdmin"
    actions   = ["kms:*"]
    resources = ["*"]

    principals {
      type        = "AWS"
      identifiers = ["arn:aws:iam::${data.aws_caller_identity.compliance.account_id}:root"]
    }
  }

  statement {
    sid = "AllowEnclaveAuditSealerEncryption"
    actions = [
      "kms:Encrypt",
      "kms:Decrypt",
      "kms:GenerateDataKey",
      "kms:DescribeKey"
    ]
    resources = ["*"]

    principals {
      type        = "AWS"
      identifiers = [aws_iam_role.audit_sealer.arn]
    }

    condition {
      test     = "StringEquals"
      variable = "kms:ViaService"
      values   = ["s3.${data.aws_region.current.name}.amazonaws.com"]
    }
  }
}

resource "aws_kms_key" "compliance_audit" {
  provider                = aws.compliance
  description             = "Compliance Account CMK encrypting 6-year HIPAA Object Lock WORM audit archives"
  deletion_window_in_days = 30
  enable_key_rotation     = true
  policy                  = data.aws_iam_policy_document.kms_compliance_audit.json

  tags = {
    GraceKeyScope = "enclave-infrastructure"
  }
}

resource "aws_kms_alias" "compliance_audit" {
  provider      = aws.compliance
  name          = "alias/grace-${var.environment}-compliance-audit-worm"
  target_key_id = aws_kms_key.compliance_audit.key_id
}

resource "aws_s3_bucket" "compliance_audit_access_logs" {
  provider = aws.compliance
  bucket   = "grace-${var.environment}-audit-worm-logs-${data.aws_caller_identity.compliance.account_id}"
}

resource "aws_s3_bucket_ownership_controls" "compliance_audit_access_logs" {
  provider = aws.compliance
  bucket   = aws_s3_bucket.compliance_audit_access_logs.id

  rule {
    object_ownership = "BucketOwnerEnforced"
  }
}

resource "aws_s3_bucket_public_access_block" "compliance_audit_access_logs" {
  provider                = aws.compliance
  bucket                  = aws_s3_bucket.compliance_audit_access_logs.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_versioning" "compliance_audit_access_logs" {
  provider = aws.compliance
  bucket   = aws_s3_bucket.compliance_audit_access_logs.id

  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "compliance_audit_access_logs" {
  provider = aws.compliance
  bucket   = aws_s3_bucket.compliance_audit_access_logs.id

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

data "aws_iam_policy_document" "compliance_audit_access_logs_policy" {
  provider = aws.compliance

  statement {
    sid       = "AllowS3ServerAccessLogging"
    actions   = ["s3:PutObject"]
    resources = ["${aws_s3_bucket.compliance_audit_access_logs.arn}/worm-audit/*"]

    principals {
      type        = "Service"
      identifiers = ["logging.s3.amazonaws.com"]
    }

    condition {
      test     = "StringEquals"
      variable = "aws:SourceAccount"
      values   = [data.aws_caller_identity.compliance.account_id]
    }

    condition {
      test     = "ArnLike"
      variable = "aws:SourceArn"
      values   = [aws_s3_bucket.compliance_audit_worm.arn]
    }
  }

  statement {
    sid       = "DenyInsecureTransport"
    effect    = "Deny"
    actions   = ["s3:*"]
    resources = [aws_s3_bucket.compliance_audit_access_logs.arn, "${aws_s3_bucket.compliance_audit_access_logs.arn}/*"]

    principals {
      type        = "*"
      identifiers = ["*"]
    }

    condition {
      test     = "Bool"
      variable = "aws:SecureTransport"
      values   = ["false"]
    }
  }
}

resource "aws_s3_bucket_policy" "compliance_audit_access_logs" {
  provider = aws.compliance
  bucket   = aws_s3_bucket.compliance_audit_access_logs.id
  policy   = data.aws_iam_policy_document.compliance_audit_access_logs_policy.json
}

resource "aws_s3_bucket_lifecycle_configuration" "compliance_audit_access_logs" {
  provider = aws.compliance
  bucket   = aws_s3_bucket.compliance_audit_access_logs.id

  rule {
    id     = "expire-compliance-access-logs"
    status = "Enabled"

    filter {}

    expiration {
      days = 365
    }

    noncurrent_version_expiration {
      noncurrent_days = 90
    }

    abort_incomplete_multipart_upload {
      days_after_initiation = 7
    }
  }
}

resource "aws_s3_bucket" "compliance_audit_worm" {
  provider            = aws.compliance
  bucket              = "grace-${var.environment}-audit-worm-${data.aws_caller_identity.compliance.account_id}"
  object_lock_enabled = true
  force_destroy       = false
}

resource "aws_s3_bucket_ownership_controls" "compliance_audit_worm" {
  provider = aws.compliance
  bucket   = aws_s3_bucket.compliance_audit_worm.id

  rule {
    object_ownership = "BucketOwnerEnforced"
  }
}

resource "aws_s3_bucket_public_access_block" "compliance_audit_worm" {
  provider                = aws.compliance
  bucket                  = aws_s3_bucket.compliance_audit_worm.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_versioning" "compliance_audit_worm" {
  provider = aws.compliance
  bucket   = aws_s3_bucket.compliance_audit_worm.id

  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_object_lock_configuration" "compliance_audit_worm" {
  provider = aws.compliance
  bucket   = aws_s3_bucket.compliance_audit_worm.id

  rule {
    default_retention {
      mode = "COMPLIANCE"
      days = var.worm_retention_days
    }
  }

  depends_on = [aws_s3_bucket_versioning.compliance_audit_worm]
}

resource "aws_s3_bucket_server_side_encryption_configuration" "compliance_audit_worm" {
  provider = aws.compliance
  bucket   = aws_s3_bucket.compliance_audit_worm.id

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm     = "aws:kms"
      kms_master_key_id = aws_kms_key.compliance_audit.arn
    }
    bucket_key_enabled = true
  }
}

resource "aws_s3_bucket_logging" "compliance_audit_worm" {
  provider      = aws.compliance
  bucket        = aws_s3_bucket.compliance_audit_worm.id
  target_bucket = aws_s3_bucket.compliance_audit_access_logs.id
  target_prefix = "worm-audit/"
}

data "aws_iam_policy_document" "compliance_audit_worm_policy" {
  provider = aws.compliance

  statement {
    sid = "AllowEnclaveAuditSealerAppendOnly"
    actions = [
      "s3:PutObject",
      "s3:PutObjectRetention"
    ]
    resources = ["${aws_s3_bucket.compliance_audit_worm.arn}/*"]

    principals {
      type        = "AWS"
      identifiers = [aws_iam_role.audit_sealer.arn]
    }
  }

  statement {
    sid       = "DenyInsecureTransport"
    effect    = "Deny"
    actions   = ["s3:*"]
    resources = [aws_s3_bucket.compliance_audit_worm.arn, "${aws_s3_bucket.compliance_audit_worm.arn}/*"]

    principals {
      type        = "*"
      identifiers = ["*"]
    }

    condition {
      test     = "Bool"
      variable = "aws:SecureTransport"
      values   = ["false"]
    }
  }

  statement {
    sid    = "DenyAuditDeletionAndRetentionBypass"
    effect = "Deny"
    actions = [
      "s3:DeleteObject",
      "s3:DeleteObjectVersion",
      "s3:BypassGovernanceRetention"
    ]
    resources = ["${aws_s3_bucket.compliance_audit_worm.arn}/*"]

    principals {
      type        = "*"
      identifiers = ["*"]
    }
  }
}

resource "aws_s3_bucket_policy" "compliance_audit_worm" {
  provider = aws.compliance
  bucket   = aws_s3_bucket.compliance_audit_worm.id
  policy   = data.aws_iam_policy_document.compliance_audit_worm_policy.json
}

resource "aws_lb" "phi_api" {
  name                       = "${local.name_prefix}-api-alb"
  internal                   = false
  load_balancer_type         = "application"
  security_groups            = [aws_security_group.phi_alb.id]
  subnets                    = aws_subnet.public[*].id
  drop_invalid_header_fields = true
  enable_deletion_protection = true
}

resource "aws_lb_target_group" "phi_api" {
  name        = "${local.name_prefix}-api-tg"
  port        = 8443
  protocol    = "HTTPS"
  target_type = "ip"
  vpc_id      = aws_vpc.phi_enclave.id

  health_check {
    enabled             = true
    protocol            = "HTTPS"
    path                = "/health"
    matcher             = "200"
    healthy_threshold   = 2
    unhealthy_threshold = 3
    interval            = 30
    timeout             = 5
  }
}

resource "aws_lb_listener" "phi_api_https" {
  load_balancer_arn = aws_lb.phi_api.arn
  port              = 443
  protocol          = "HTTPS"
  ssl_policy        = "ELBSecurityPolicy-TLS13-1-3-2021-06"
  certificate_arn   = var.api_acm_certificate_arn

  default_action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.phi_api.arn
  }
}

resource "aws_lb" "rtc_media" {
  name                       = "${local.name_prefix}-rtc-nlb"
  internal                   = false
  load_balancer_type         = "network"
  subnets                    = aws_subnet.public[*].id
  enable_deletion_protection = true
}

resource "aws_secretsmanager_secret" "enclave_runtime" {
  name                    = "grace/${var.environment}/enclave-runtime"
  description             = "KMS-encrypted Zone-1 HIPAA enclave runtime credentials (grace_app DATABASE_URL, internal TLS PEM cert/key, Telnyx BAA, LiveKit BAA, carrier webhook secret)"
  kms_key_id              = aws_kms_key.phi_data.arn
  recovery_window_in_days = 30
}

resource "aws_cloudwatch_log_group" "enclave_api" {
  name              = "/grace/${var.environment}/enclave-api"
  retention_in_days = 365
  kms_key_id        = aws_kms_key.enclave_logs.arn
}

resource "aws_iam_role" "enclave_ecs_execution" {
  name               = "${local.name_prefix}-ecs-execution-role"
  assume_role_policy = data.aws_iam_policy_document.ecs_task_assume.json
}

resource "aws_iam_role_policy_attachment" "enclave_ecs_execution" {
  role       = aws_iam_role.enclave_ecs_execution.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy"
}

data "aws_iam_policy_document" "enclave_ecs_execution_secrets" {
  statement {
    sid     = "ReadRuntimeAndRdsSecrets"
    actions = ["secretsmanager:GetSecretValue"]
    resources = [
      aws_secretsmanager_secret.enclave_runtime.arn,
      aws_db_instance.phi_postgres.master_user_secret[0].secret_arn
    ]
  }

  statement {
    sid       = "DecryptRuntimeSecrets"
    actions   = ["kms:Decrypt"]
    resources = [aws_kms_key.phi_data.arn]
  }
}

resource "aws_iam_role_policy" "enclave_ecs_execution_secrets" {
  name   = "${local.name_prefix}-ecs-execution-secrets"
  role   = aws_iam_role.enclave_ecs_execution.id
  policy = data.aws_iam_policy_document.enclave_ecs_execution_secrets.json
}

resource "aws_ecs_cluster" "phi_enclave" {
  name = "${local.name_prefix}-cluster"

  setting {
    name  = "containerInsights"
    value = "enabled"
  }
}

resource "aws_ecs_task_definition" "enclave_api" {
  family                   = "${local.name_prefix}-api"
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = "1024"
  memory                   = "2048"
  execution_role_arn       = aws_iam_role.enclave_ecs_execution.arn
  task_role_arn            = aws_iam_role.enclave_app.arn

  container_definitions = jsonencode([
    {
      name                   = "enclave-api"
      image                  = var.enclave_api_image
      essential              = true
      readonlyRootFilesystem = true
      portMappings = [
        {
          containerPort = 8443
          protocol      = "tcp"
        }
      ]
      environment = [
        { name = "ENCLAVE_ZONE_MODE", value = "two-zone-hipaa" },
        { name = "ZONE1_BAA_EXECUTED", value = "true" },
        { name = "AWS_REGION", value = data.aws_region.current.name },
        { name = "AWS_ACCOUNT_ID", value = data.aws_caller_identity.enclave.account_id },
        { name = "PORT", value = "8443" },
        { name = "WEB_ORIGIN", value = "https://${local.app_subdomain}.${var.domain_name}" },
        { name = "PUBLIC_API_ORIGIN", value = "https://${local.api_subdomain}.${var.domain_name}" },
        { name = "RDS_HOST", value = aws_db_instance.phi_postgres.address },
        { name = "RDS_PORT", value = tostring(aws_db_instance.phi_postgres.port) },
        { name = "RDS_DATABASE", value = var.rds_database_name },
        { name = "DOCUMENT_VAULT_BUCKET", value = aws_s3_bucket.document_vault.bucket }
      ]
      secrets = [
        { name = "DATABASE_URL", valueFrom = "${aws_secretsmanager_secret.enclave_runtime.arn}:DATABASE_URL::" },
        { name = "TLS_CERT_PEM", valueFrom = "${aws_secretsmanager_secret.enclave_runtime.arn}:TLS_CERT_PEM::" },
        { name = "TLS_KEY_PEM", valueFrom = "${aws_secretsmanager_secret.enclave_runtime.arn}:TLS_KEY_PEM::" },
        { name = "TELNYX_BAA_API_KEY", valueFrom = "${aws_secretsmanager_secret.enclave_runtime.arn}:TELNYX_BAA_API_KEY::" },
        { name = "TELNYX_CONNECTION_ID", valueFrom = "${aws_secretsmanager_secret.enclave_runtime.arn}:TELNYX_CONNECTION_ID::" },
        { name = "LIVEKIT_BAA_URL", valueFrom = "${aws_secretsmanager_secret.enclave_runtime.arn}:LIVEKIT_BAA_URL::" },
        { name = "CARRIER_WEBHOOK_SECRET", valueFrom = "${aws_secretsmanager_secret.enclave_runtime.arn}:CARRIER_WEBHOOK_SECRET::" }
      ]
      logConfiguration = {
        logDriver = "awslogs"
        options = {
          "awslogs-group"         = aws_cloudwatch_log_group.enclave_api.name
          "awslogs-region"        = data.aws_region.current.name
          "awslogs-stream-prefix" = "enclave-api"
        }
      }
    }
  ])
}

resource "aws_ecs_service" "enclave_api" {
  name                              = "${local.name_prefix}-api"
  cluster                           = aws_ecs_cluster.phi_enclave.id
  task_definition                   = aws_ecs_task_definition.enclave_api.arn
  desired_count                     = var.enclave_api_desired_count
  launch_type                       = "FARGATE"
  health_check_grace_period_seconds = 60

  network_configuration {
    subnets          = aws_subnet.private_app[*].id
    security_groups  = [aws_security_group.phi_app.id]
    assign_public_ip = false
  }

  load_balancer {
    target_group_arn = aws_lb_target_group.phi_api.arn
    container_name   = "enclave-api"
    container_port   = 8443
  }

  depends_on = [aws_lb_listener.phi_api_https]
}

resource "cloudflare_record" "api_dns_only" {
  zone_id = var.cloudflare_zone_id
  name    = local.api_subdomain
  type    = "CNAME"
  content = aws_lb.phi_api.dns_name
  ttl     = 300
  proxied = false
  comment = "Zone 1 PHI API — gray-cloud DNS-only so Cloudflare never terminates TLS or proxies PHI"
}

resource "cloudflare_record" "rtc_dns_only" {
  zone_id = var.cloudflare_zone_id
  name    = local.rtc_subdomain
  type    = "CNAME"
  content = aws_lb.rtc_media.dns_name
  ttl     = 300
  proxied = false
  comment = "Zone 1 WebRTC media plane — gray-cloud DNS-only so Cloudflare never proxies PHI media"
}

resource "aws_organizations_policy" "hipaa_enclave_guardrail" {
  count       = var.attach_organization_scp ? 1 : 0
  name        = "GraceHipaaEnclaveServiceGuardrail-${var.environment}"
  description = "Blocks non-HIPAA-eligible AWS services, unapproved regions, unencrypted storage, and audit tampering."
  type        = "SERVICE_CONTROL_POLICY"
  content     = file("${path.module}/scp.json")
}

resource "aws_organizations_policy_attachment" "hipaa_enclave_guardrail" {
  count     = var.attach_organization_scp ? 1 : 0
  policy_id = aws_organizations_policy.hipaa_enclave_guardrail[0].id
  target_id = var.phi_enclave_ou_id
}
