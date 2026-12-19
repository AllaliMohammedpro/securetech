param([string]$Profile = 'securetech', [string]$Region = 'eu-north-1')
$ErrorActionPreference = 'Stop'
$env:AWS_PAGER = ''
$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$workDirectory = Join-Path $repoRoot '.tools/aws-securetech'
New-Item -ItemType Directory -Force $workDirectory | Out-Null

function Invoke-SecureTechAws([string[]]$Arguments) {
    $serviceRegion = $Region
    if ($Arguments[0] -eq 'freetier') { $serviceRegion = 'us-east-1' }
    $result = & aws @Arguments --profile $Profile --region $serviceRegion --output json
    if ($LASTEXITCODE -ne 0) { throw "AWS failed: $($Arguments[0]) $($Arguments[1])" }
    if ($result) { return ($result -join "`n" | ConvertFrom-Json) }
}

function Write-AwsInput([string]$Name, $Value) {
    $path = Join-Path $workDirectory $Name
    [IO.File]::WriteAllText($path, ($Value | ConvertTo-Json -Depth 15), [Text.UTF8Encoding]::new($false))
    return "file://$($path.Replace('\', '/'))"
}

$plan = Invoke-SecureTechAws @('freetier', 'get-account-plan-state')
if ($plan.accountPlanType -ne 'FREE' -or $plan.accountPlanStatus -ne 'ACTIVE') {
    throw 'This script only provisions within an active FREE account plan.'
}
if ([decimal]$plan.accountPlanRemainingCredits.amount -lt 30) { throw 'Insufficient credit headroom for this staging configuration.' }
$existing = Invoke-SecureTechAws @('ec2', 'describe-instances', '--filters', 'Name=tag:Project,Values=SecureTech', 'Name=instance-state-name,Values=pending,running,stopping,stopped')
$instances = @($existing.Reservations | ForEach-Object { $_.Instances })
if ($instances.Count -gt 0) {
    $instances | Select-Object InstanceId, InstanceType, State | ConvertTo-Json -Depth 3
    exit 0
}
$roles = Invoke-SecureTechAws @('iam', 'list-roles')
$roleName = 'securetech-staging-ssm'
if ($roleName -notin $roles.Roles.RoleName) {
    $trust = Write-AwsInput 'trust.json' @{Version='2012-10-17'; Statement=@(@{Effect='Allow'; Principal=@{Service='ec2.amazonaws.com'}; Action='sts:AssumeRole'})}
    Invoke-SecureTechAws @('iam', 'create-role', '--role-name', $roleName, '--assume-role-policy-document', $trust) | Out-Null
}
Invoke-SecureTechAws @('iam', 'attach-role-policy', '--role-name', $roleName, '--policy-arn', 'arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore') | Out-Null
$profiles = Invoke-SecureTechAws @('iam', 'list-instance-profiles')
if ($roleName -notin $profiles.InstanceProfiles.InstanceProfileName) {
    Invoke-SecureTechAws @('iam', 'create-instance-profile', '--instance-profile-name', $roleName) | Out-Null
    Invoke-SecureTechAws @('iam', 'add-role-to-instance-profile', '--instance-profile-name', $roleName, '--role-name', $roleName) | Out-Null
}
$vpcs = Invoke-SecureTechAws @('ec2', 'describe-vpcs', '--filters', 'Name=is-default,Values=true')
$vpcId = $vpcs.Vpcs[0].VpcId
if (-not $vpcId) { throw 'Default VPC not found; choose the project network explicitly.' }
$subnets = Invoke-SecureTechAws @('ec2', 'describe-subnets', '--filters', "Name=vpc-id,Values=$vpcId", 'Name=default-for-az,Values=true')
$groups = Invoke-SecureTechAws @('ec2', 'describe-security-groups', '--filters', "Name=vpc-id,Values=$vpcId", 'Name=group-name,Values=securetech-staging-private')
if ($groups.SecurityGroups.Count -eq 0) {
    $group = Invoke-SecureTechAws @('ec2', 'create-security-group', '--group-name', 'securetech-staging-private', '--description', 'SecureTech private staging via SSM only; no inbound ports', '--vpc-id', $vpcId)
    $groupId = $group.GroupId
} else { $groupId = $groups.SecurityGroups[0].GroupId }
$ami = Invoke-SecureTechAws @('ssm', 'get-parameter', '--name', '/aws/service/ami-amazon-linux-latest/al2023-ami-kernel-default-x86_64')
$bootstrap = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'bootstrap.sh')).Replace("`r", '')
$request = @{
    ImageId=$ami.Parameter.Value; InstanceType='t3.small'; MinCount=1; MaxCount=1
    ClientToken='securetech-staging-v4-20261218'
    IamInstanceProfile=@{Name=$roleName}
    UserData=[Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($bootstrap))
    NetworkInterfaces=@(@{DeviceIndex=0; SubnetId=$subnets.Subnets[0].SubnetId; Groups=@($groupId); AssociatePublicIpAddress=$true})
    BlockDeviceMappings=@(@{DeviceName='/dev/xvda'; Ebs=@{VolumeSize=20; VolumeType='gp3'; Encrypted=$true; DeleteOnTermination=$true}})
    MetadataOptions=@{HttpTokens='required'; HttpEndpoint='enabled'}
    CreditSpecification=@{CpuCredits='standard'}
    TagSpecifications=@(@{ResourceType='instance'; Tags=@(@{Key='Name';Value='securetech-staging'},@{Key='Project';Value='SecureTech'},@{Key='Environment';Value='staging'})},@{ResourceType='volume';Tags=@(@{Key='Project';Value='SecureTech'})})
}
$inputPath = Write-AwsInput 'launch.json' $request
Start-Sleep -Seconds 10
$launched = Invoke-SecureTechAws @('ec2', 'run-instances', '--cli-input-json', $inputPath)
$launched.Instances | Select-Object InstanceId, InstanceType, PrivateIpAddress | ConvertTo-Json
