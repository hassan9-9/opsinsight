resource "aws_cloudwatch_log_group" "api" {
  name              = "/opsinsight/demo/api"
  retention_in_days = 14
}

resource "aws_cloudwatch_log_group" "worker" {
  name              = "/opsinsight/demo/worker"
  retention_in_days = 14
}

resource "aws_cloudwatch_log_group" "migrate" {
  name              = "/opsinsight/demo/migrate"
  retention_in_days = 14
}
