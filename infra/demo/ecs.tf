locals {
  image_uri = "${aws_ecr_repository.api.repository_url}:${var.image_tag}"

  common_environment = [
    { name = "NODE_ENV", value = "production" },
    { name = "PORT", value = "4000" },
    { name = "LOG_LEVEL", value = "info" },
    { name = "LOG_PRETTY", value = "false" },
    { name = "COOKIE_SECURE", value = "true" },
    { name = "TRUST_PROXY_HOPS", value = "2" },
    { name = "CORS_ORIGIN", value = var.web_origin },
    { name = "REDIS_URL", value = local.redis_url },
    { name = "AI_PROVIDER", value = var.ai_provider },
    { name = "AI_MODEL", value = var.ai_model },
    { name = "AI_MAX_TOOL_CALLS", value = tostring(var.ai_max_tool_calls) },
    { name = "AI_MAX_OUTPUT_TOKENS", value = tostring(var.ai_max_output_tokens) },
    { name = "AI_REQUEST_TIMEOUT_MS", value = tostring(var.ai_request_timeout_ms) },
    { name = "AI_DAILY_REQUEST_CAP", value = tostring(var.ai_daily_request_cap) },
    { name = "AI_INPUT_COST_PER_MTOK", value = tostring(var.ai_input_cost_per_mtok) },
    { name = "AI_OUTPUT_COST_PER_MTOK", value = tostring(var.ai_output_cost_per_mtok) },
    { name = "CHAT_RATE_LIMIT_PER_MINUTE", value = tostring(var.chat_rate_limit_per_minute) },
  ]

  secret_database_url = {
    name      = "DATABASE_URL"
    valueFrom = "${aws_secretsmanager_secret.app.arn}:DATABASE_URL::"
  }

  secret_direct_url = {
    name      = "DIRECT_URL"
    valueFrom = "${aws_secretsmanager_secret.app.arn}:DIRECT_URL::"
  }

  secret_jwt = {
    name      = "JWT_SECRET"
    valueFrom = "${aws_secretsmanager_secret.app.arn}:JWT_SECRET::"
  }

  secret_ai_key = {
    name      = "AI_API_KEY"
    valueFrom = "${aws_secretsmanager_secret.app.arn}:AI_API_KEY::"
  }
}

resource "aws_ecs_cluster" "demo" {
  name = "${var.name_prefix}-demo"

  setting {
    name  = "containerInsights"
    value = "disabled"
  }

  tags = {
    Name = "${var.name_prefix}-demo"
  }
}

resource "aws_ecs_task_definition" "api" {
  family                   = "${var.name_prefix}-demo-api"
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = tostring(var.api_cpu)
  memory                   = tostring(var.api_memory)
  execution_role_arn       = aws_iam_role.ecs_execution.arn
  task_role_arn            = aws_iam_role.ecs_task.arn

  runtime_platform {
    operating_system_family = "LINUX"
    cpu_architecture        = "X86_64"
  }

  container_definitions = jsonencode([
    {
      name        = "api"
      image       = local.image_uri
      essential   = true
      command     = ["node", "dist/main.js"]
      stopTimeout = 30
      portMappings = [
        {
          containerPort = 4000
          hostPort      = 4000
          protocol      = "tcp"
        }
      ]
      environment = local.common_environment
      secrets = [
        local.secret_database_url,
        local.secret_jwt,
        local.secret_ai_key,
      ]
      logConfiguration = {
        logDriver = "awslogs"
        options = {
          "awslogs-group"         = aws_cloudwatch_log_group.api.name
          "awslogs-region"        = var.region
          "awslogs-stream-prefix" = "api"
        }
      }
    }
  ])
}

resource "aws_ecs_task_definition" "worker" {
  family                   = "${var.name_prefix}-demo-worker"
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = tostring(var.worker_cpu)
  memory                   = tostring(var.worker_memory)
  execution_role_arn       = aws_iam_role.ecs_execution.arn
  task_role_arn            = aws_iam_role.ecs_task.arn

  runtime_platform {
    operating_system_family = "LINUX"
    cpu_architecture        = "X86_64"
  }

  container_definitions = jsonencode([
    {
      name        = "worker"
      image       = local.image_uri
      essential   = true
      command     = ["node", "dist/worker.js"]
      stopTimeout = 120
      environment = local.common_environment
      secrets = [
        local.secret_database_url,
        local.secret_jwt,
        local.secret_ai_key,
      ]
      logConfiguration = {
        logDriver = "awslogs"
        options = {
          "awslogs-group"         = aws_cloudwatch_log_group.worker.name
          "awslogs-region"        = var.region
          "awslogs-stream-prefix" = "worker"
        }
      }
    }
  ])
}

resource "aws_ecs_task_definition" "migrate" {
  family                   = "${var.name_prefix}-demo-migrate"
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = "256"
  memory                   = "512"
  execution_role_arn       = aws_iam_role.ecs_execution.arn
  task_role_arn            = aws_iam_role.ecs_task.arn

  runtime_platform {
    operating_system_family = "LINUX"
    cpu_architecture        = "X86_64"
  }

  container_definitions = jsonencode([
    {
      name      = "migrate"
      image     = local.image_uri
      essential = true
      command = [
        "./node_modules/.bin/prisma",
        "migrate",
        "deploy",
      ]
      environment = [
        { name = "NODE_ENV", value = "production" },
      ]
      secrets = [
        local.secret_database_url,
        local.secret_direct_url,
      ]
      logConfiguration = {
        logDriver = "awslogs"
        options = {
          "awslogs-group"         = aws_cloudwatch_log_group.migrate.name
          "awslogs-region"        = var.region
          "awslogs-stream-prefix" = "migrate"
        }
      }
    }
  ])
}

resource "aws_ecs_service" "api" {
  name                               = "${var.name_prefix}-demo-api"
  cluster                            = aws_ecs_cluster.demo.id
  task_definition                    = aws_ecs_task_definition.api.arn
  desired_count                      = var.api_desired_count
  launch_type                        = "FARGATE"
  health_check_grace_period_seconds  = 60
  deployment_minimum_healthy_percent = 100
  deployment_maximum_percent         = 200

  network_configuration {
    subnets          = aws_subnet.public[*].id
    security_groups  = [aws_security_group.api.id]
    assign_public_ip = true
  }

  load_balancer {
    target_group_arn = aws_lb_target_group.api.arn
    container_name   = "api"
    container_port   = 4000
  }

  deployment_circuit_breaker {
    enable   = true
    rollback = true
  }

  lifecycle {
    ignore_changes = [task_definition]
  }

  depends_on = [
    aws_lb_listener.https,
    aws_iam_role_policy.ecs_execution_secrets,
  ]
}

resource "aws_ecs_service" "worker" {
  name            = "${var.name_prefix}-demo-worker"
  cluster         = aws_ecs_cluster.demo.id
  task_definition = aws_ecs_task_definition.worker.arn
  desired_count   = var.worker_desired_count
  launch_type     = "FARGATE"

  network_configuration {
    subnets          = aws_subnet.public[*].id
    security_groups  = [aws_security_group.worker.id]
    assign_public_ip = true
  }

  lifecycle {
    ignore_changes = [task_definition]
  }

  depends_on = [
    aws_iam_role_policy.ecs_execution_secrets,
  ]
}
