data "aws_caller_identity" "current" {}

resource "aws_iam_openid_connect_provider" "gitlab" {
  url            = "https://gitlab.com"
  client_id_list = ["https://gitlab.com"]
  # GitLab.com intermediate CA thumbprint (documented by GitLab for AWS OIDC).
  thumbprint_list = ["b3dd760eee66f5b2ae52b4083ae87c4c4b2a9f55"]

  tags = {
    Name = "${var.name_prefix}-gitlab-oidc"
  }
}

locals {
  # MRs and develop build + scan without AWS credentials; only main and v* tags push (ADR-0037).
  # gitlab_oidc_sub_main = "project_path:${var.gitlab_project_path}:ref_type:branch:ref:main"
  # gitlab_oidc_sub_tags = "project_path:${var.gitlab_project_path}:ref_type:tag:ref:v*"

  gitlab_oidc_sub_main = "project_id:${var.gitlab_project_id}:ref_type:branch:ref:main"
  gitlab_oidc_sub_tags = "project_id:${var.gitlab_project_id}:ref_type:tag:ref:v*"
}

data "aws_iam_policy_document" "ci_push_assume" {
  statement {
    effect = "Allow"

    principals {
      type        = "Federated"
      identifiers = [aws_iam_openid_connect_provider.gitlab.arn]
    }

    actions = ["sts:AssumeRoleWithWebIdentity"]

    condition {
      test     = "StringEquals"
      variable = "gitlab.com:aud"
      values   = ["https://gitlab.com"]
    }

    condition {
      test     = "StringLike"
      variable = "gitlab.com:sub"
      values = [
        local.gitlab_oidc_sub_main,
        local.gitlab_oidc_sub_tags,
      ]
    }
  }
}

resource "aws_iam_role" "ci_push" {
  name               = "${var.name_prefix}-ci-push"
  assume_role_policy = data.aws_iam_policy_document.ci_push_assume.json
}

data "aws_iam_policy_document" "ci_push" {
  statement {
    sid    = "EcrAuth"
    effect = "Allow"
    actions = [
      "ecr:GetAuthorizationToken",
    ]
    resources = ["*"]
  }

  statement {
    sid    = "EcrPush"
    effect = "Allow"
    actions = [
      "ecr:BatchCheckLayerAvailability",
      "ecr:CompleteLayerUpload",
      "ecr:InitiateLayerUpload",
      "ecr:PutImage",
      "ecr:UploadLayerPart",
      "ecr:BatchGetImage",
      "ecr:DescribeImages",
      "ecr:DescribeRepositories",
      "ecr:GetDownloadUrlForLayer",
      "ecr:ListImages",
    ]
    resources = [aws_ecr_repository.api.arn]
  }
}

resource "aws_iam_role_policy" "ci_push" {
  name   = "${var.name_prefix}-ci-push"
  role   = aws_iam_role.ci_push.id
  policy = data.aws_iam_policy_document.ci_push.json
}

data "aws_iam_policy_document" "ci_deploy_assume" {
  statement {
    effect = "Allow"

    principals {
      type        = "Federated"
      identifiers = [aws_iam_openid_connect_provider.gitlab.arn]
    }

    actions = ["sts:AssumeRoleWithWebIdentity"]

    condition {
      test     = "StringEquals"
      variable = "gitlab.com:aud"
      values   = ["https://gitlab.com"]
    }

    condition {
      test     = "StringLike"
      variable = "gitlab.com:sub"
      values = [
        local.gitlab_oidc_sub_tags,
      ]
    }
  }
}

resource "aws_iam_role" "ci_deploy" {
  name               = "${var.name_prefix}-ci-deploy"
  assume_role_policy = data.aws_iam_policy_document.ci_deploy_assume.json
}

data "aws_iam_policy_document" "ci_deploy" {
  # deploy-api resolves the release digest from ECR by tag (rollback without job artifacts).
  statement {
    sid    = "EcrResolveReleaseDigest"
    effect = "Allow"
    actions = [
      "ecr:DescribeImages",
    ]
    resources = [aws_ecr_repository.api.arn]
  }

  statement {
    sid    = "EcsTaskDefinitions"
    effect = "Allow"
    actions = [
      "ecs:DescribeTaskDefinition",
      "ecs:RegisterTaskDefinition",
      "ecs:ListTaskDefinitions",
    ]
    resources = ["*"]
  }

  statement {
    sid    = "EcsServicesAndRun"
    effect = "Allow"
    actions = [
      "ecs:DescribeServices",
      "ecs:UpdateService",
      "ecs:RunTask",
      "ecs:DescribeTasks",
      "ecs:DescribeClusters",
      "ecs:ListTasks",
      "ecs:TagResource",
    ]
    resources = [
      aws_ecs_cluster.demo.arn,
      "arn:aws:ecs:${var.region}:${data.aws_caller_identity.current.account_id}:service/${aws_ecs_cluster.demo.name}/*",
      "arn:aws:ecs:${var.region}:${data.aws_caller_identity.current.account_id}:task/${aws_ecs_cluster.demo.name}/*",
      "arn:aws:ecs:${var.region}:${data.aws_caller_identity.current.account_id}:task-definition/${aws_ecs_task_definition.api.family}:*",
      "arn:aws:ecs:${var.region}:${data.aws_caller_identity.current.account_id}:task-definition/${aws_ecs_task_definition.worker.family}:*",
      "arn:aws:ecs:${var.region}:${data.aws_caller_identity.current.account_id}:task-definition/${aws_ecs_task_definition.migrate.family}:*",
    ]
  }

  statement {
    sid    = "PassTaskRoles"
    effect = "Allow"
    actions = [
      "iam:PassRole",
    ]
    resources = [
      aws_iam_role.ecs_execution.arn,
      aws_iam_role.ecs_task.arn,
    ]
  }

  statement {
    sid    = "MigrateLogs"
    effect = "Allow"
    actions = [
      "logs:GetLogEvents",
      "logs:DescribeLogStreams",
    ]
    resources = [
      aws_cloudwatch_log_group.migrate.arn,
      "${aws_cloudwatch_log_group.migrate.arn}:*",
    ]
  }
}

resource "aws_iam_role_policy" "ci_deploy" {
  name   = "${var.name_prefix}-ci-deploy"
  role   = aws_iam_role.ci_deploy.id
  policy = data.aws_iam_policy_document.ci_deploy.json
}
