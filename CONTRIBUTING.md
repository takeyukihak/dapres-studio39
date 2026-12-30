# Contributing to Studio 39

Use the [private form](https://dapres-audio.com/report/) for a bug report.
See [SUPPORT.md](SUPPORT.md) for details.

For a code change, open a focused pull request. Describe the old and new
behaviour, the smallest way to reproduce the difference and the tests you ran.
Flag changes that could affect saved sessions, parameter IDs, MIDI or sound.
Keep third-party notices and identify the source of any new material.

For a local Mac build, follow [README.txt](README.txt) and run
`/bin/bash BuildMac.sh` from `Native/`. Avoid `Release.command` for development.
It can submit installers to Apple.

The [verification workflow](.github/workflows/verify.yml) runs audio and MIDI
tests on Apple silicon. It skips plug-in packaging, signing, notarization and
DAW sessions. Release tags also check the two source manifests.

Keep personal information, credentials, receipts, session files and build
output out of commits and public discussions. Review and merging are not
guaranteed.
