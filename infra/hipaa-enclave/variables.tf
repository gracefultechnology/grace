variable "environment" {
  description = "Deployment environment identifier for the HIPAA PHI enclave."
  type        = string
  default     = "prod"

  validation {
    condition     = contains(["staging", "prod"], var.environment)
    error_message = "environment must be either staging or prod."
  }
}

variable "aws_region" {
  description = "Approved US HIPAA AWS region for the PHI enclave."
  type        = string
  default     = "us-east-1"

  validation {
    condition     = contains(["us-east-1", "us-west-2"], var.aws_region)
    error_message = "aws_region must be an approved US HIPAA region (us-east-1 or us-west-2)."
  }
}

variable "availability_zones" {
  description = "At least two availability zones for Multi-AZ RDS and private enclave subnets."
  type        = list(string)
  default     = ["us-east-1a", "us-east-1b"]

  validation {
    condition     = length(var.availability_zones) >= 2
    error_message = "At least two availability zones are required for Multi-AZ HIPAA resilience."
  }
}

variable "vpc_cidr" {
  description = "IPv4 CIDR block for the AWS Artifact $0-BAA PHI enclave VPC."
  type        = string
  default     = "10.42.0.0/16"
}

variable "compliance_account_role_arn" {
  description = "IAM role ARN in the isolated Compliance AWS Account that owns the 6-year WORM audit bucket."
  type        = string

  validation {
    condition     = can(regex("^arn:aws:iam::[0-9]{12}:role/.+$", var.compliance_account_role_arn))
    error_message = "compliance_account_role_arn must be a valid AWS IAM role ARN in the separate Compliance account."
  }
}

variable "api_acm_certificate_arn" {
  description = "ACM TLS certificate ARN for the enclave hostname (enclave.graceforseniors.com) terminated directly on the enclave ALB."
  type        = string

  validation {
    condition     = can(regex("^arn:aws:acm:[a-z0-9-]+:[0-9]{12}:certificate/.+$", var.api_acm_certificate_arn))
    error_message = "api_acm_certificate_arn must be a valid AWS ACM certificate ARN."
  }
}

variable "api_ingress_cidrs" {
  description = "IPv4 CIDR ranges permitted to reach the enclave TLS 1.3 ALB on port 443."
  type        = list(string)
  default     = ["0.0.0.0/0"]
}

variable "baa_egress_cidrs" {
  description = "Explicit IPv4 CIDR allowlist for outbound TLS 443 via private NAT to executed-BAA Telnyx, LiveKit, and scrubbed Zone-2 API endpoints (0.0.0.0/0 is forbidden)."
  type        = list(string)
  default     = []

  validation {
    condition     = alltrue([for cidr in var.baa_egress_cidrs : cidr != "0.0.0.0/0" && can(cidrhost(cidr, 0))])
    error_message = "baa_egress_cidrs must contain valid non-wildcard IPv4 CIDRs (0.0.0.0/0 is forbidden)."
  }
}

variable "cloudflare_zone_id" {
  description = "Cloudflare DNS zone ID for graceforseniors.com (Zone 0 static edge; the enclave hostname stays DNS-only gray-cloud)."
  type        = string
}

variable "domain_name" {
  description = "Apex domain served via Zone 0 Cloudflare DNS."
  type        = string
  default     = "graceforseniors.com"
}

variable "rds_instance_class" {
  description = "RDS PostgreSQL instance class for the Multi-AZ PHI enclave database."
  type        = string
  default     = "db.r7g.large"
}

variable "rds_engine_version" {
  description = "PostgreSQL engine version supporting pgaudit."
  type        = string
  default     = "16.6"
}

variable "rds_allocated_storage_gb" {
  description = "Initial encrypted gp3 storage allocation in GiB."
  type        = number
  default     = 100
}

variable "rds_max_allocated_storage_gb" {
  description = "Maximum autoscaling encrypted gp3 storage in GiB."
  type        = number
  default     = 1000
}

variable "rds_database_name" {
  description = "Primary PostgreSQL database name."
  type        = string
  default     = "grace_enclave"
}

variable "rds_master_username" {
  description = "Bootstrap RDS master username; application runtime must use grace_app (NOBYPASSRLS)."
  type        = string
  default     = "grace_admin"
}

variable "worm_retention_days" {
  description = "S3 Object Lock Compliance Mode retention in days (2192 days = 6 years + leap days for HIPAA)."
  type        = number
  default     = 2192

  validation {
    condition     = var.worm_retention_days >= 2192
    error_message = "HIPAA audit logs require at least 2192 days (6 years + leap days) in Compliance Mode."
  }
}

variable "attach_organization_scp" {
  description = "Whether to create and attach the AWS Organizations HIPAA Service Control Policy to phi_enclave_ou_id."
  type        = bool
  default     = true
}

variable "phi_enclave_ou_id" {
  description = "AWS Organizations OU ID (ou-xxxx-xxxxxxxx) containing the PHI Enclave AWS account(s)."
  type        = string
  default     = ""

  validation {
    condition     = !var.attach_organization_scp || can(regex("^ou-[0-9a-z]{4,32}-[a-z0-9]{8,32}$", var.phi_enclave_ou_id))
    error_message = "phi_enclave_ou_id must be a valid AWS Organizations OU ID when attach_organization_scp is true."
  }
}

variable "enclave_api_image" {
  description = "ECR image for the Zone-1 enclave, pinned by digest."
  type        = string

  validation {
    condition     = can(regex("^[0-9]{12}\\.dkr\\.ecr\\.[a-z0-9-]+\\.amazonaws\\.com/[^@]+@sha256:[0-9a-f]{64}$", var.enclave_api_image))
    error_message = "enclave_api_image must be an ECR image pinned by sha256 digest."
  }
}

variable "enclave_api_desired_count" {
  description = "Desired number of Multi-AZ Fargate tasks serving the Zone-1 PHI enclave API."
  type        = number
  default     = 2

  validation {
    condition     = var.enclave_api_desired_count >= 1
    error_message = "enclave_api_desired_count must be at least 1."
  }
}

variable "org_management_role_arn" {
  description = "IAM role ARN in the AWS Organizations management account that owns the Service Control Policy."
  type        = string
  default     = ""

  validation {
    condition     = !var.attach_organization_scp || can(regex("^arn:aws:iam::[0-9]{12}:role/.+$", var.org_management_role_arn))
    error_message = "org_management_role_arn must be a role in the management account when attach_organization_scp is true."
  }
}

variable "deploy_role_arn" {
  description = "IAM role ARN that applies this stack; the Service Control Policy lets only it tag keys and set public access blocks."
  type        = string

  validation {
    condition     = can(regex("^arn:aws:iam::[0-9]{12}:role/.+$", var.deploy_role_arn))
    error_message = "deploy_role_arn must be a valid AWS IAM role ARN."
  }
}

variable "zone1_baa_executed" {
  description = "Whether the AWS BAA covering Zone 1 has been executed; missed-reminder alerts stay off until it is."
  type        = bool
  default     = false
  nullable    = false
}

variable "telnyx_baa_executed" {
  description = "Whether the Telnyx BAA has been executed; outbound voice stays off until it is."
  type        = bool
  default     = false
  nullable    = false
}

variable "telnyx_baa_api_url" {
  description = "Telnyx API origin covered by the executed BAA."
  type        = string
  default     = ""

  validation {
    condition     = var.telnyx_baa_executed ? can(regex("^https://[a-z0-9.-]+$", var.telnyx_baa_api_url)) : var.telnyx_baa_api_url == ""
    error_message = "telnyx_baa_api_url must be an https URL exactly when telnyx_baa_executed is true."
  }
}

variable "livekit_baa_url" {
  description = "LiveKit SFU URL covered by an executed BAA, or null when calling is not set up."
  type        = string
  default     = null

  validation {
    condition     = var.livekit_baa_url == null || can(regex("^https://[a-z0-9.-]+$", var.livekit_baa_url))
    error_message = "livekit_baa_url must be an https URL or null."
  }
}

variable "fcm_origin" {
  description = "Android push origin, or null when Android alerts are not set up. The enclave-runtime secret must hold FCM_AUTH_TOKEN before this is set."
  type        = string
  default     = null

  validation {
    condition     = var.fcm_origin == null || can(regex("^https://[a-z0-9.-]+$", var.fcm_origin))
    error_message = "fcm_origin must be an https URL or null."
  }
}

variable "fcm_project_id" {
  description = "Firebase project that holds the Companion's Android app."
  type        = string
  default     = null

  validation {
    condition     = (var.fcm_project_id == null) == (var.fcm_origin == null)
    error_message = "fcm_project_id must be set exactly when fcm_origin is set."
  }
}

variable "apns_origin" {
  description = "Apple push origin, or null when iPhone alerts are not set up. The enclave-runtime secret must hold APNS_AUTH_TOKEN before this is set."
  type        = string
  default     = null

  validation {
    condition     = var.apns_origin == null || can(regex("^https://[a-z0-9.-]+$", var.apns_origin))
    error_message = "apns_origin must be an https URL or null."
  }
}

variable "apns_bundle_id" {
  description = "Bundle ID of the Companion's iPhone app."
  type        = string
  default     = "technology.graceful.companion"
  nullable    = false
}
