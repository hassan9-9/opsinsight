output "ecr_repository_url" {
  value = aws_ecr_repository.api.repository_url
}

output "alb_dns_name" {
  value = aws_lb.api.dns_name
}

output "api_url" {
  description = "HTTPS base URL for the API (scheme + domain)."
  value       = "https://${var.api_domain_name}"
}

output "cluster_name" {
  value = aws_ecs_cluster.demo.name
}

output "api_service_name" {
  value = aws_ecs_service.api.name
}

output "worker_service_name" {
  value = aws_ecs_service.worker.name
}

output "api_task_family" {
  value = aws_ecs_task_definition.api.family
}

output "worker_task_family" {
  value = aws_ecs_task_definition.worker.family
}

output "migrate_task_family" {
  value = aws_ecs_task_definition.migrate.family
}

output "public_subnet_ids" {
  value = aws_subnet.public[*].id
}

output "api_security_group_id" {
  value = aws_security_group.api.id
}

output "secret_arn" {
  value = aws_secretsmanager_secret.app.arn
}

output "redis_url" {
  description = "TLS Redis URL for BullMQ (also injected as REDIS_URL on tasks)."
  value       = local.redis_url
}

output "ci_push_role_arn" {
  value = aws_iam_role.ci_push.arn
}

output "ci_deploy_role_arn" {
  value = aws_iam_role.ci_deploy.arn
}

output "acm_certificate_arn" {
  value = aws_acm_certificate.api.arn
}

output "acm_validation_records" {
  description = "DNS CNAMEs required for ACM validation when Route 53 is not managed."
  value = [
    for dvo in aws_acm_certificate.api.domain_validation_options : {
      domain = dvo.domain_name
      name   = dvo.resource_record_name
      type   = dvo.resource_record_type
      value  = dvo.resource_record_value
    }
  ]
}

output "region" {
  value = var.region
}

output "web_domain_name" {
  description = "Production web hostname (Vercel custom domain)."
  value       = var.web_domain_name
}

output "web_url" {
  value = "https://${var.web_domain_name}"
}
