param([string]$Profile = 'securetech')
$ErrorActionPreference = 'Stop'
$instanceId = 'i-07277e317483662c6'
function Invoke-AwsJson([string[]]$Arguments) {
    $result = & aws @Arguments --profile $Profile --region eu-north-1 --output json
    if ($LASTEXITCODE) { throw 'AWS request failed' }
    $result | ConvertFrom-Json
}
$identity = Invoke-AwsJson @('sts', 'get-caller-identity')
if ($identity.Account -ne '777772035783') { throw 'Unexpected AWS account' }
$response = Invoke-AwsJson @('ec2', 'describe-instances', '--instance-ids', $instanceId)
$instance = $response.Reservations[0].Instances[0]
if (-not ($instance.Tags | Where-Object { $_.Key -eq 'Project' -and $_.Value -eq 'SecureTech' })) {
    throw 'The target does not belong to SecureTech'
}
$response = Invoke-AwsJson @('ec2', 'describe-security-groups', '--filters',
    ('Name=vpc-id,Values=' + $instance.VpcId), 'Name=group-name,Values=securetech-public-web')
$group = $response.SecurityGroups | Select-Object -First 1
if (-not $group) {
    $tags = '[{"ResourceType":"security-group","Tags":[{"Key":"Project","Value":"SecureTech"}]}]'
    $path = Join-Path ([IO.Path]::GetTempPath()) ('securetech-tags-' + [guid]::NewGuid() + '.json')
    try {
        [IO.File]::WriteAllText($path, $tags)
        $created = Invoke-AwsJson @('ec2', 'create-security-group', '--group-name', 'securetech-public-web',
            '--description', 'SecureTech public HTTP redirect and HTTPS only', '--vpc-id', $instance.VpcId,
            '--tag-specifications', ('file://' + $path))
    } finally { Remove-Item -LiteralPath $path -ErrorAction SilentlyContinue }
    $response = Invoke-AwsJson @('ec2', 'describe-security-groups', '--group-ids', $created.GroupId)
    $group = $response.SecurityGroups[0]
}
if ($group.OwnerId -ne $identity.Account -or -not ($group.Tags | Where-Object {
    $_.Key -eq 'Project' -and $_.Value -eq 'SecureTech'
})) { throw 'Unexpected public security group owner or project' }
foreach ($rule in $group.IpPermissions) {
    if ($rule.IpProtocol -ne 'tcp' -or $rule.FromPort -ne $rule.ToPort -or $rule.FromPort -notin @(80,443)) {
        throw 'Unexpected inbound rule; review the group before attaching it'
    }
}
foreach ($port in @(80,443)) {
    $exists = $group.IpPermissions | Where-Object {
        $_.IpProtocol -eq 'tcp' -and $_.FromPort -eq $port -and $_.ToPort -eq $port -and
        ($_.IpRanges | Where-Object CidrIp -EQ '0.0.0.0/0')
    }
    if (-not $exists) {
        $null = Invoke-AwsJson @('ec2', 'authorize-security-group-ingress', '--group-id', $group.GroupId,
            '--protocol', 'tcp', '--port', [string]$port, '--cidr', '0.0.0.0/0')
    }
}
$network = $instance.NetworkInterfaces | Where-Object { $_.Attachment.DeviceIndex -eq 0 }
$groups = @($network.Groups.GroupId) + @($group.GroupId) | Select-Object -Unique
$null = Invoke-AwsJson (@('ec2', 'modify-network-interface-attribute', '--network-interface-id',
    $network.NetworkInterfaceId, '--groups') + $groups)
Write-Output ('Public HTTP/HTTPS enabled for SecureTech only: ' + $group.GroupId)
