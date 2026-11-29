output "vpc_id" {
  description = "HIPAA PHI enclave VPC ID."
  value       = aws_vpc.phi_enclave.id
}

output "private_app_subnet_ids" {
  description = "Private compute subnet IDs hosting ECS Fargate services and PrivateLink endpoints."
  value       = aws_subnet.private_app[*].id
}

output "isolated_db_subnet_ids" {
  description = "Isolated Multi-AZ database subnet IDs with zero internet route."
  value       = aws_subnet.isolated_db[*].id
}

output "rds_endpoint" {
  description = "Private Multi-AZ RDS PostgreSQL endpoint (TLS forced, pgvector + pgAudit enabled)."
  value       = aws_db_instance.phi_postgres.endpoint
}

output "rds_master_secret_arn" {
  description = "AWS Secrets Manager ARN holding the KMS-encrypted RDS master credential."
  value       = aws_db_instance.phi_postgres.master_user_secret[0].secret_arn
}

output "phi_data_kms_key_arn" {
  description = "KMS CMK ARN encrypting RDS storage, Secrets Manager, and per-household H-DEK wrapping."
  value       = aws_kms_key.phi_data.arn
}

output "document_vault_bucket_name" {
  description = "Private S3 Document Vault bucket name (KMS CMK + H-DEK envelope encryption)."
  value       = aws_s3_bucket.document_vault.id
}

output "document_vault_kms_key_arn" {
  description = "KMS CMK ARN for the private S3 Document Vault."
  value       = aws_kms_key.document_vault.arn
}

output "compliance_audit_worm_bucket_name" {
  description = "Separate Compliance AWS Account S3 bucket with 2192-day Object Lock Compliance Mode."
  value       = aws_s3_bucket.compliance_audit_worm.id
}

output "audit_merkle_signing_kms_key_arn" {
  description = "Asymmetric ECC_NIST_P256 KMS key ARN signing hourly audit Merkle roots."
  value       = aws_kms_key.audit_merkle_signing.arn
}

output "bedrock_runtime_vpc_endpoint_id" {
  description = "AWS Bedrock Runtime PrivateLink VPC endpoint ID."
  value       = aws_vpc_endpoint.bedrock_runtime.id
}

output "api_dns_record_fqdn" {
  description = "Gray-cloud DNS-only Cloudflare FQDN for api.graceforseniors.com pointing directly to the enclave ALB."
  value       = cloudflare_record.api_dns_only.hostname
}

output "rtc_dns_record_fqdn" {
  description = "Gray-cloud DNS-only Cloudflare FQDN for rtc.graceforseniors.com pointing directly to the enclave NLB."
  value       = cloudflare_record.rtc_dns_only.hostname
}

output "hipaa_scp_policy_id" {
  description = "AWS Organizations Service Control Policy ID blocking non-BAA AWS services."
  value       = var.attach_organization_scp ? aws_organizations_policy.hipaa_enclave_guardrail[0].id : null
}

output "enclave_runtime_secret_arn" {
  description = "AWS Secrets Manager ARN holding KMS-encrypted Zone-1 runtime secrets."
  value       = aws_secretsmanager_secret.enclave_runtime.arn
}

output "enclave_ecs_cluster_arn" {
  description = "ECS Fargate cluster ARN running the Zone-1 HIPAA PHI enclave API."
  value       = aws_ecs_cluster.phi_enclave.arn
}

output "enclave_ecs_service_name" {
  description = "ECS Fargate service name for the Zone-1 HIPAA PHI enclave API."
  value       = aws_ecs_service.enclave_api.name
}
