# --- viewer-request (Lambda@Edge) ---
# Lambda@Edge functions are invoked by both lambda.amazonaws.com and
# edgelambda.amazonaws.com, so the trust policy must allow both.
data "aws_iam_policy_document" "lambda_edge_assume_role" {
  statement {
    effect  = "Allow"
    actions = ["sts:AssumeRole"]

    principals {
      type        = "Service"
      identifiers = ["lambda.amazonaws.com", "edgelambda.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "viewer_request_lambda" {
  name               = "${var.project_name}-viewer-request"
  assume_role_policy = data.aws_iam_policy_document.lambda_edge_assume_role.json
  tags               = local.common_tags
}

resource "aws_iam_role_policy_attachment" "viewer_request_basic_execution" {
  role       = aws_iam_role.viewer_request_lambda.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole"
}

# --- origin-failover (regional Lambda) ---
data "aws_iam_policy_document" "lambda_assume_role" {
  statement {
    effect  = "Allow"
    actions = ["sts:AssumeRole"]

    principals {
      type        = "Service"
      identifiers = ["lambda.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "origin_failover_lambda" {
  name               = "${var.project_name}-origin-failover"
  assume_role_policy = data.aws_iam_policy_document.lambda_assume_role.json
  tags               = local.common_tags
}

resource "aws_iam_role_policy_attachment" "origin_failover_basic_execution" {
  role       = aws_iam_role.origin_failover_lambda.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole"
}

data "aws_iam_policy_document" "origin_failover_s3_access" {
  # Objects live under the same /images prefix CloudFront's origin_path
  # points at (see cloudfront.tf), so this Lambda reads/writes the exact
  # keys CloudFront's S3 origin will look up on subsequent requests.
  statement {
    sid       = "ReadOriginals"
    effect    = "Allow"
    actions   = ["s3:GetObject"]
    resources = ["${aws_s3_bucket.images.arn}/images/originals/*"]
  }

  statement {
    sid       = "WriteTransformedCache"
    effect    = "Allow"
    actions   = ["s3:PutObject"]
    resources = ["${aws_s3_bucket.images.arn}/images/transformed/*"]
  }
}

resource "aws_iam_role_policy" "origin_failover_s3_access" {
  name   = "${var.project_name}-origin-failover-s3"
  role   = aws_iam_role.origin_failover_lambda.id
  policy = data.aws_iam_policy_document.origin_failover_s3_access.json
}
