output "function_name" {
  value = aws_lambda_function.check.function_name
}

output "alarm_name" {
  value = aws_cloudwatch_metric_alarm.down.alarm_name
}
