# Requires dist/origin-failover.zip to already exist — run
# `npm run build:origin-failover` (see scripts/build-origin-failover.sh,
# which uses Docker to install sharp's linux/x86_64 native binary
# regardless of the build machine's own OS/arch) before
# `terraform plan`/`apply`.
resource "aws_lambda_function" "origin_failover" {
  function_name    = "${var.project_name}-origin-failover"
  role             = aws_iam_role.origin_failover_lambda.arn
  handler          = "src/index.handler"
  runtime          = "nodejs22.x"
  architectures    = ["x86_64"]
  filename         = "${path.module}/dist/origin-failover.zip"
  source_code_hash = filebase64sha256("${path.module}/dist/origin-failover.zip")

  memory_size = 1024
  timeout     = 15

  environment {
    variables = {
      BUCKET_NAME = aws_s3_bucket.images.bucket
    }
  }

  tags = local.common_tags
}

resource "aws_cloudwatch_log_group" "origin_failover" {
  name              = "/aws/lambda/${aws_lambda_function.origin_failover.function_name}"
  retention_in_days = 14
  tags              = local.common_tags
}

# CloudFront reaches this function as a custom origin via its Function URL,
# authenticated with SigV4 through the distribution's Origin Access Control
# (see cloudfront.tf) rather than a public/anonymous URL.
resource "aws_lambda_function_url" "origin_failover" {
  function_name      = aws_lambda_function.origin_failover.function_name
  authorization_type = "AWS_IAM"
}

resource "aws_lambda_permission" "allow_cloudfront_invoke_function_url" {
  statement_id           = "AllowCloudFrontServicePrincipal"
  action                 = "lambda:InvokeFunctionUrl"
  function_name          = aws_lambda_function.origin_failover.function_name
  principal              = "cloudfront.amazonaws.com"
  source_arn             = aws_cloudfront_distribution.images.arn
  function_url_auth_type = "AWS_IAM"
}
