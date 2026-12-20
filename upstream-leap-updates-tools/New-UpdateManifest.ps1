param(
    [Parameter(Mandatory)][string]$ApkPath,
    [Parameter(Mandatory)][ValidatePattern('^[0-9]+\.[0-9]+\.[0-9]+$')][string]$VersionName,
    [Parameter(Mandatory)][ValidateRange(1,2147483647)][int]$VersionCode,
    [Parameter(Mandatory)][string]$ReleaseNote,
    [Parameter(Mandatory)][string]$OutputPath,
    [string]$SigningDirectory = (Join-Path $env:USERPROFILE '.android\leap-updates-signing')
)

$ErrorActionPreference = 'Stop'
$apk = Get-Item -LiteralPath $ApkPath
if ($apk.Name -ne "xiaoling-$VersionName.apk") { throw 'APK name must match the release version.' }
$metadata = [ordered]@{
    platform = 'android'
    versionName = $VersionName
    versionCode = $VersionCode
    downloadUrl = "https://github.com/nanamitk/leap-updates/releases/download/v$VersionName/$($apk.Name)"
    releaseNote = $ReleaseNote
    forceUpdate = $false
    sha256 = (Get-FileHash -LiteralPath $apk.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
    fileSize = $apk.Length
}
$payload = [Text.Encoding]::UTF8.GetBytes(($metadata | ConvertTo-Json -Compress))
$password = (Get-Content -Raw -LiteralPath (Join-Path $SigningDirectory 'password.dpapi')).Trim() | ConvertTo-SecureString
$credential = [pscredential]::new('xiaoling', $password)
$certificates = [Security.Cryptography.X509Certificates.X509Certificate2Collection]::new()
$certificates.Import((Join-Path $SigningDirectory 'leap-updates.p12'), $credential.GetNetworkCredential().Password,
    [Security.Cryptography.X509Certificates.X509KeyStorageFlags]::EphemeralKeySet)
$certificate = $certificates | Where-Object HasPrivateKey | Select-Object -First 1
$sha256 = [Security.Cryptography.HashAlgorithmName]::SHA256
if (-not $certificate -or $certificate.GetCertHashString($sha256) -ne '7E633759F5FE67AB6A8A4350B5C9605B17129AA6BE8FEF052B9AB4A702C47B0F') {
    throw 'Certificate does not match the APK update channel.'
}
$privateKey = [Security.Cryptography.X509Certificates.RSACertificateExtensions]::GetRSAPrivateKey($certificate)
$publicKey = [Security.Cryptography.X509Certificates.RSACertificateExtensions]::GetRSAPublicKey($certificate)
try {
    $padding = [Security.Cryptography.RSASignaturePadding]::Pkcs1
    $signature = $privateKey.SignData($payload, $sha256, $padding)
    if (-not $publicKey.VerifyData($payload, $signature, $sha256, $padding)) { throw 'Manifest signature verification failed.' }
    [ordered]@{
        payload = [Convert]::ToBase64String($payload)
        signature = [Convert]::ToBase64String($signature)
    } | ConvertTo-Json | Set-Content -LiteralPath $OutputPath -Encoding utf8
} finally {
    $privateKey.Dispose()
    $publicKey.Dispose()
    $certificate.Dispose()
}

