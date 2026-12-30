#!/bin/bash
# Studio 39 / Imprint. Keep the local Mac's measurements in its build folder.
set -euo pipefail
export LC_ALL=C PATH=/usr/bin:/bin:/usr/sbin:/sbin
unset CDPATH PERL5OPT PERL5LIB PERLLIB DAPRES_IMPRINT_PNG
umask 077

fail() { printf 'Imprint check failed. %s\n' "$1" >&2; exit 1; }
verify() {
    [[ -s "$1" && -f "$1" && ! -L "$1" ]] || fail 'Missing measurement file.'
    /usr/bin/perl - "$1" <<'PERL'
use strict;
use warnings;
my $path = shift;
open my $tsv, '<:raw', $path or die "Cannot read Imprint results\n";
die "Unexpected result size\n" if -s $tsv > 131072;
my $header = join "\t", qw(product model rate block type first_sample first_live_poll_ms peak start_px motion_px moving_pairs live_frames tail_peak bypass_error reset_peak compared_floats bit_mismatches first_mismatched_float max_abs_delta status);
my $line = <$tsv>;
die "Unexpected Imprint columns\n" unless defined($line) && $line eq "$header\n";

my @products = qw(Facet Alloy Matter Frost Scatter Contact Duet Relief Fork Pixel Fold Quartet Press Accord Crest Current Resonance Map Divide Liquid Strata Polarity Balance Aperture Logic Junction Impact Reference Inflection);
my %effect = map { $_ => 1 } qw(Frost Scatter Contact Quartet Press Divide Liquid Strata Polarity Balance Aperture Logic Junction Impact);
# Exact counts of interleaved channel samples in the 127-frame tests.
# Map runs longer to capture its first draw. Frost has extra dry latency.
my %normal = (44100 => 78486, 48000 => 85090, 96000 => 169418);
my %longer = (44100 => 203708, 48000 => 221234, 96000 => 441960);
my $count = 0;
for my $product (@products) {
    my $type = $effect{$product} ? 'FX' : 'MIDI';
    my @models = $product eq 'Resonance' ? qw(Modal Slack) : qw(default);
    for my $rate (44100, 48000, 96000) {
        for my $model (@models) {
            my $where = "$product / $model / $rate Hz";
            my $row = <$tsv>;
            die "$where missing or truncated\n" unless defined($row) && $row =~ s/\n\z//;
            my @v = split /\t/, $row, -1;
            die "$where unexpected result\n" unless @v == 20
                && join("\t", @v[0..4]) eq join("\t", $product, $model, $rate, 127, $type)
                && join("\t", @v[16..19]) eq "0\t-1\t0\tPASS";
            for my $i (5, 6, 8, 9, 10, 11, 15) {
                die "$where invalid count\n" unless $v[$i] =~ /\A(?:0|[1-9][0-9]{0,8})\z/;
            }
            for my $i (7, 12, 13, 14) {
                die "$where invalid level\n" unless $v[$i] =~ /\A(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]{1,2})?\z/
                    && $v[$i] <= 3.402824e38;
            }
            my $expected = $product eq 'Map' ? $longer{$rate} : $normal{$rate} + ($product eq 'Frost' ? 508 : 0);
            my $duration = $product eq 'Map' ? 2100 : 680;
            # Poll times are floored in milliseconds, onset is a sample index.
            my $onset = 1000 * $v[5] / $rate;
            die "$where onset or timing\n" unless $onset < $duration + 3
                && $v[6] + 1 > $onset && $v[6] <= $onset + 43 && $v[7] > 1e-6;
            die "$where invalid movement\n" unless $v[8] >= 12 && $v[9] >= 12
                && $v[11] >= 2 && $v[11] <= 8 && $v[10] >= 1 && $v[10] < $v[11];
            die "$where bypass, reset or audio comparison\n" unless
                $v[13] < 1e-6 && $v[14] < 1e-7 && $v[15] == $expected;
            ++$count;
        }
    }
}
die "Unexpected Imprint row count\n" unless $count == 90 && eof($tsv);
close $tsv or die "Cannot close Imprint measurements\n";
PERL
}

if [[ $# == 2 && "$1" == --verify ]]; then
    verify "$2"
    exit 0
fi
[[ $# == 1 && -d "$1" && ! -L "$1" ]] || fail 'Expected a build directory.'
build=$(cd -P -- "$1" && pwd -P)
tests=$(cd -P -- "$(dirname "$0")" && pwd -P)
out="$build/Imprint.tsv"
[[ ! -L "$out" && ( ! -e "$out" || -f "$out" ) ]] || fail 'Unexpected measurement destination.'
# Keep previous evidence on a rerun without letting stale results pass as new.
if [[ -f "$out" ]]; then
    previous=$(mktemp "$build/.Imprint.previous.XXXXXXXX")
    mv "$out" "$previous"
fi
part=$(mktemp "$build/.Imprint.pending.XXXXXXXX")
trap 'rm -f -- "$part"' EXIT
trap 'exit 130' INT HUP TERM
/bin/bash "$tests/ImprintTests.sh" "$build" >"$part" || fail 'A processor or editor test failed.'
verify "$part"
[[ ! -e "$out" && ! -L "$out" ]] || fail 'Concurrent measurement detected.'
mv "$part" "$out"
trap - EXIT INT HUP TERM
printf 'Imprint 90/90 PASS  /  29 editors, 3 sample rates, 2 Resonance modes\n'
