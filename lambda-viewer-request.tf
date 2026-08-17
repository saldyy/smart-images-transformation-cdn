# Requires dist/viewer-request.zip to already exist — run
# `npm run build:viewer-request` (see scripts/build-viewer-request.sh)
# before `terraform plan`/`apply`.
#
# Runtime is nodejs22.x. Lambda@Edge's supported runtime list can lag behind
# regular Lambda; if nodejs22.x isn't available for Lambda@Edge at apply
# time, lower this value — the handler code has no version-specific
# dependencies and will run unmodified on an older Node runtime.
resource "aws_lambda_function" "viewer_request" {
  provider = aws.us_east_1

  function_name    = "${var.project_name}-viewer-request"
  role             = aws_iam_role.viewer_request_lambda.arn
  handler          = "index.handler"
  runtime          = "nodejs22.x"
  filename         = "${path.module}/dist/viewer-request.zip"
  source_code_hash = filebase64sha256("${path.module}/dist/viewer-request.zip")
  publish          = true

  # Lambda@Edge viewer-request/viewer-response triggers cap memory at 128MB
  # and timeout at 5s; this function only does URL/querystring parsing.
  memory_size = 128
  timeout     = 5

  tags = local.common_tags
}
