output "state_bucket_name" {
  description = "S3 bucket for demo Terraform remote state."
  value       = aws_s3_bucket.tf_state.id
}

output "state_bucket_arn" {
  description = "ARN of the Terraform state bucket."
  value       = aws_s3_bucket.tf_state.arn
}

output "region" {
  description = "Region where the state bucket lives."
  value       = var.region
}
