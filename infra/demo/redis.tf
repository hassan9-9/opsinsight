resource "aws_elasticache_subnet_group" "demo" {
  name       = "${var.name_prefix}-demo"
  subnet_ids = aws_subnet.private[*].id
}

resource "aws_elasticache_parameter_group" "valkey" {
  name   = "${var.name_prefix}-demo-valkey"
  family = "valkey8"

  parameter {
    name  = "maxmemory-policy"
    value = "noeviction"
  }
}

resource "aws_elasticache_replication_group" "demo" {
  replication_group_id = "${var.name_prefix}-demo"
  description          = "OpsInsight demo Valkey for BullMQ"

  engine               = "valkey"
  engine_version       = "8.0"
  node_type            = "cache.t4g.micro"
  num_cache_clusters   = 1
  port                 = 6379
  parameter_group_name = aws_elasticache_parameter_group.valkey.name
  subnet_group_name    = aws_elasticache_subnet_group.demo.name
  security_group_ids   = [aws_security_group.redis.id]

  at_rest_encryption_enabled = true
  transit_encryption_enabled = true
  # No AUTH token in v1; security group is the boundary (ADR-0033).

  automatic_failover_enabled = false
  multi_az_enabled           = false

  tags = {
    Name = "${var.name_prefix}-demo-valkey"
  }
}

locals {
  redis_url = "rediss://${aws_elasticache_replication_group.demo.primary_endpoint_address}:6379"
}
