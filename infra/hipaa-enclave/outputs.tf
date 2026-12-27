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
  description = "Private Multi-AZ RDS PostgreSQL endpoint (TLS forced, pgAudit enabled)."
  value       = aws_db_instance.phi_postgres.endpoint
}

output "phi_data_kms_key_arn" {
  description = "KMS CMK ARN encrypting RDS storage and Secrets Manager."
  value       = aws_kms_key.phi_data.arn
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
  value       = aws_vpc_endpoint.interface["bedrock-runtime"].id
}

output "enclave_dns_record_fqdn" {
  description = "Gray-cloud DNS-only Cloudflare FQDN pointing directly to the enclave ALB."
  value       = cloudflare_record.enclave_dns_only.hostname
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

output "enclave_ecr_repository_url" {
  description = "ECR repository that enclave-image.yml pushes to."
  value       = aws_ecr_repository.enclave_api.repository_url
}

output "enclave_migrate_run_task" {
  description = "Input of `aws ecs run-task` for the schema migration; `pnpm cli enclave migrate --task` reads it."
  value = {
    cluster        = aws_ecs_cluster.phi_enclave.arn
    taskDefinition = aws_ecs_task_definition.enclave_migrate.arn
    launchType     = "FARGATE"
    networkConfiguration = {
      awsvpcConfiguration = {
        subnets        = aws_subnet.private_app[*].id
        securityGroups = [aws_security_group.phi_migrate.id]
        assignPublicIp = "DISABLED"
      }
    }
  }
}
