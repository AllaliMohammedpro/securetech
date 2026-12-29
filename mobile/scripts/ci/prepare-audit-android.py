"""Apply the F3 audit profile only to an isolated Expo prebuild."""
import json
import sys
from pathlib import Path

project = Path(sys.argv[1])
phase = sys.argv[2]
if phase == "expo":
    config_path = project / "app.json"
    config = json.loads(config_path.read_text())
    config["expo"].update(
        name="SecureTech Audit F3",
        scheme="securetech-audit-f3",
        android={
            "package": "com.securetech.audit.f3",
            "allowBackup": False,
            "blockedPermissions": [
                "android.permission.SYSTEM_ALERT_WINDOW",
                "android.permission.READ_EXTERNAL_STORAGE",
                "android.permission.WRITE_EXTERNAL_STORAGE",
            ],
        },
    )
    config_path.write_text(json.dumps(config, indent=2) + "\n")
    sys.exit(0)
if phase != "native":
    sys.exit("Expected expo or native preparation phase.")

android = project / "android"
app = android / "app"
gradle = app / "build.gradle"
source = gradle.read_text()
debug_signing = "signingConfig signingConfigs.debug"
if source.count(debug_signing) != 2:
    sys.exit("Unexpected debug signing configuration in Expo template.")
first, before_release, after_release = source.split(debug_signing)
gradle.write_text(first + debug_signing + before_release + "// CI signs the release separately." + after_release)

wrapper = android / "gradle/wrapper/gradle-wrapper.properties"
source = wrapper.read_text()
if not any(line.endswith("/gradle-9.4.1-bin.zip") for line in source.splitlines()) or "distributionSha256Sum" in source:
    sys.exit("Unexpected Gradle wrapper configuration.")
wrapper.write_text(source + "\ndistributionSha256Sum=2ab2958f2a1e51120c326cad6f385153bb11ee93b3c216c5fccebfdfbb7ec6cb\n")

main = app / "src/main"
manifest = main / "AndroidManifest.xml"
source = manifest.read_text()
start = "<application "
if source.count(start) != 1 or 'android:allowBackup="false"' not in source:
    sys.exit("Expected one application with backups disabled by Expo.")
manifest.write_text(source.replace(
    start, start + 'android:usesCleartextTraffic="false" '
    'android:networkSecurityConfig="@xml/audit_network_security" '
    'android:fullBackupContent="false" android:dataExtractionRules="@xml/audit_data_extraction" ',
))

resources = main / "res/xml"
resources.mkdir(parents=True, exist_ok=True)
(resources / "audit_network_security.xml").write_text('''<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
    <base-config cleartextTrafficPermitted="false">
        <trust-anchors><certificates src="system" /></trust-anchors>
    </base-config>
</network-security-config>
''')
domains = ("root", "file", "database", "sharedpref", "external", "device_root",
           "device_file", "device_database", "device_sharedpref")
exclusions = "\n".join(f'        <exclude domain="{domain}" path="." />' for domain in domains)
(resources / "audit_data_extraction.xml").write_text(f'''<?xml version="1.0" encoding="utf-8"?>
<data-extraction-rules>
    <cloud-backup disableIfNoEncryptionCapabilities="true">
{exclusions}
    </cloud-backup>
    <device-transfer>
{exclusions}
    </device-transfer>
</data-extraction-rules>
''')
