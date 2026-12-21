resource "aws_secretsmanager_secret" "app" {
  name                    = "${var.name_prefix}/demo/app"
  description             = "OpsInsight demo app secrets (values put via AWS CLI, never in Terraform state)"
  recovery_window_in_days = 0

  tags = {
    Name = "${var.name_prefix}-demo-app"
  }
}

# Secret *values* are never managed here. After apply:
#   aws secretsmanager put-secret-value \
#     --secret-id opsinsight/demo/app \
#     --secret-string file://secrets.demo.json
# JSON keys: DATABASE_URL, DIRECT_URL, JWT_SECRET, AI_API_KEY
