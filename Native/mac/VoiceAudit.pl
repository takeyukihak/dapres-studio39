#!/usr/bin/perl
# Private read-only inventory. One Universal D'APRES binary per call.
# TSV (no header): product format arch new4 new5 shared4 shared5 full4 full5
# new4/5 count distinct 118-byte timbres introduced by the 0.7.3 banks.
# shared4/5 count distinct timbres present in the three earlier Plaits banks.
# full4/5 indicate a complete byte-identical 4096-byte bank including names.
# Review ANY new or full hit, even one or a partial bank. Shared-only hits do
# not establish that either later bank is present. Zero means no exact hits,
# not proof of clearance or absence in transformed or compressed forms.
# Returns 0 for a completed inventory (including hits). Nonzero is inconclusive.
use strict;
use warnings;
use Digest::SHA qw(sha256_hex);
sub fail { die "Voice inventory incomplete: $_[0]\n"; }
@ARGV == 1 or fail('expected one binary');
my $path=$ARGV[0];
my ($product, $format)=$path=~m{(?:^|/)([A-Za-z][A-Za-z0-9]*)\.(component|vst3)/Contents/MacOS/\1\z};
defined $format or fail('unsupported bundle path');
$format=$format eq 'component' ? 'AU' : 'VST3';
my (%group,%total,%full);
while (<DATA>) {
    chomp;
    /^([NSB][45]) ([0-9a-f]{64})$/ or fail('invalid fingerprint data');
    my ($g,$h)=($1,$2);
    if ($g=~/^B/) { $full{$g}=$h; }
    else { !exists($group{$h}) or fail('duplicate fingerprint'); $group{$h}=$g; $total{$g}++; }
}
join(',',@total{qw(N4 N5 S4 S5)}) eq '28,16,4,16' && keys(%full)==2 or fail('fingerprint inventory');
-f $path && !-l $path or fail('file not found');
open my $fh,'<:raw',$path or fail('cannot read binary');
my $length=-s $fh;
sub readat {
    my ($off,$len)=@_;
    ($off>=0 && $len>0 && $len<=536870912 && $off+$len<=$length) or fail('invalid binary range');
    seek($fh,$off,0) or fail('seek error');
    read($fh,my $bytes,$len)==$len or fail('short read');
    return $bytes;
}
my ($magic,$n)=unpack('NN',readat(0,8));
($magic==0xcafebabe || $magic==0xcafebabf) && $n==2 or fail('expected a universal Mach-O pair');
my $wide=($magic==0xcafebabf);
my $stride=$wide?32:20;
my %arch=(0x0100000c=>'arm64',0x01000007=>'x86_64');
my %ranges;
for (0,1) {
    my ($cpu,$sub,$off,$size)=unpack($wide?'NNQ>Q>':'NNNN',readat(8+$_*$stride,$stride));
    my $tag=$arch{$cpu};
    defined($tag) && !exists($ranges{$tag}) && $off>=8+2*$stride && $size>=32 && $off+$size<=$length or fail('invalid slice');
    my ($m,$id)=unpack('VV',readat($off,8));
    $m==0xfeedfacf && $id==$cpu or fail('Mach-O CPU mismatch');
    $ranges{$tag}=[$off,$size];
}
my ($a,$b)=sort {$a->[0]<=>$b->[0]} values %ranges;
$a->[0]+$a->[1] <= $b->[0] or fail('overlapping slices');
my @results;
for my $tag (qw(arm64 x86_64)) {
    my $bin=readat(@{$ranges{$tag}});
    my (%seen,%count);
    # This disjoint six-byte character-class filter is exhaustive for the 64
    # reference timbres (verified at generation). Candidate classification
    # requires SHA-256 matches over all 118 bytes, not a heuristic or a name.
    while ($bin =~ /[ -?]{4}[\x00-\x1f]{2}/g) {
        my $i=pos($bin)-112;
        next if $i<0 || $i+118>length($bin);
        my $h=sha256_hex(substr($bin,$i,118));
        next if !exists($group{$h});
        my $g=$group{$h};
        $count{$g}++ if !$seen{$h}++;
        my $bank='B'.substr($g,1);
        if (!$count{$bank} && $i+4096<=length($bin) && sha256_hex(substr($bin,$i,4096)) eq $full{$bank}) {
            $count{$bank}=1;
        }
    }
    push @results,join("\t",$product,$format,$tag,map { $count{$_} || 0 } qw(N4 N5 S4 S5 B4 B5))."\n";
}
close($fh) or fail('close error');
print @results or fail('report write failed');
__DATA__
B4 91e8fa6a3cde0776ffaa1c157920648860c2c5e7f13994a5afed807378f1c311
N4 4314c830a9e2f593094d53222e077f7e084b7b42beae889edc677b48ca2c59ac
N4 b25e6b333d69eda340394148749c0ccf2010e7e23304d0889c1da0d6b3078215
N4 f2cc996e3273f76c474fe8779b8804a1e1ac1d36db55a1d6f339e8fdeabcc52a
N4 531875a590ca4b0250229ad461290f88684f70218743a11931832c4ef3a1cd45
N4 76d092fb2f540185303a227e5a08117b24bd0fce011590a94eec9a62ecb59c15
N4 1d92761673cc14d133e0b931565a29219a5497c5edb71af8949b9e8a0908e6ae
N4 73f35a9b24b9a9940b5fbe7b88c977f03cac10ed1ce5f2c9c291bfdb0a80e345
N4 509fffc05310121c3ede7e1fa9d7872c27cf8be7801a48ce29196905749b1e7d
N4 f0878aa5ed1beade9f5a696add11028fc3ff4c688799267eed05f725cf7a9cc2
N4 ad9f1c439017b8205c03d59319904ea963a9e54c99747938175430cc3c7ebe4d
N4 182a8ab9c80a0c909e2f7a32b50f48c085b8861a09ef441bd8372dd6f3cf3aea
S4 1957779f4341cf202352caf85dd3be30b145c197861e293b50fc282ace56cdc7
N4 40e503753f8d008e37b953265d872fb69d9fee8dfa1a2189e1246b842651f65a
N4 9f2749811263732f0ab9b82b1b242e3673366a11291461b92b197587df09c1a5
N4 4b9773211d1df9876428558b7a993212791098ff3905e548a0be9af17867a7fc
N4 3f31d28e709104d31b493731b845715fe35cd4ba63bd8f516fd0e7fbcda35db1
N4 9e3a9b0e1660678b1df9417356f433aaa9dac6533dd8cb75bde05e0af0b1d454
N4 36475f8e3cf7eda956debef9d9aec80fec0b0e30926b0b44234572f702ee2d63
N4 570e8f17f5df43b3eddc8c473ce7344724ab0449d7ed7f5cf5a9cfd77b0ebc8c
N4 91109c055a8977092c918043aaf3d496366d1fc8f281ec21c0e7b7a250f23d43
N4 5117e73d1ed8c3d3a59fd02aaeb2d49ab330157a474a7782e271e4ca5c45cd41
N4 c4ec4fb13f193b4f06874aa7187c963304c7ac358b2004beb74bf4b2b3e89872
N4 d892e6954ab4ae2dfe56d32d0633310036b780501da56028f5939ca5d82ce94a
N4 1abe58eec1f8fa331998187caf5f4848ecec944425d87e2bd8122f357cef9b9b
N4 053d39767dbdc336face14296b68c88b2aa557e8ce44be4df158318ad128d622
S4 95863310c984be48185a928c553d503ae7780be2fee310617a94227f784e69bb
N4 dee23d15b1d055dc24b07019b283fe8e23e7896f32cf40174e6bbb8df3845338
N4 b334fe07fea32270c44fdbddfeee74c33c2a833c11a7b0d06cb3d04eeca0e143
N4 222e63796b2319380fda050c224e965815fa111c1e15fada04310c9b0be8205f
S4 ea5bc1dd65e946ecc2139ed00cfe2069a76219e5e50d05f68075ab2ce01913c4
N4 c4270ab4467eacc26dd41a0c869c9a415e3be8c189d3bc86ff8e22bb43865569
S4 2c4c851526a0a33cb14e333b82e41f05ce54ad8c6c3a81318609ce3e56ba7f92
B5 3ad8d1ef6835608d239b852ed9e0cd1ed6b1e9d8bd54b8f04a0318f299106155
S5 f98c6698fd4190d1299d014a68898bc53fa4eeecf7a2520ff22af92fa50dfd05
S5 2c2fe3782b5d7dc135f93d743e1e1c1a5189e658d356caa28cc2139ba2d5b513
S5 0d134d99c343a63eef43f629e9ad0660e8159341f4cdf954bbb6d0f2da0a2acd
S5 2d94bfd7fc424e040574f4d54b39ec29a68218822b6bbafdd7b1f6d491c2d36b
S5 a4f23900748b9c881ff929f8ed388805b25602f0faf3b4335f2bc75f0bad0779
S5 acd19c694ab1fe57aed9c69091d3e498b7d66edec0608ff15632aa2e98d6c178
S5 bc5930e53c66ec8108cfb342205d82c3dc81f19c79b82260427cacc9f894f77e
S5 0f712cf6a135943fa84bc3da8651df75bd64e9ef21463188938232fccea9753f
S5 02a34495c97a6ede321b4cdb7434c195a59575bcf910143e1a94f77a80db5ae7
S5 23dc334909be3bb0cb44d90f3cf6acee1231579de45330759ab7fc2929e6fb8c
S5 7132d90471c7142b65caea4152669aeba93f1942dad38021367755a4ea47a78f
S5 aa3b4309b02cdd28d831cd03981c8b5cb8991ec1ed4d862767c20890775b36cc
S5 aae6346eb430b8737fd3e7d036358d04529d8ce8d424a17dbe94800494f26295
S5 085206557cbef8ee8d360d5c8e4ac6b45a338299bab566561f4bb1f4290d1b23
S5 9ad0aa12749178feb7085a15a7804b8a24c7a96292873c9b9dcf6a57df2eb651
S5 733280821b5b2c8aad770500d4c45819baaf9949bdbddc9898edcc3529d90c5e
N5 838265808bdd67bdabfb8c928cde8e8fcc08f47517c55838848e07baea339063
N5 a7505cc4447392328f3621665f3adac673eb2ef7f1f923918211bffb674f2018
N5 394c870effd6660801699054495868bfc10c50706a27f25d14c0a0fabff0935c
N5 6351891b4e1b89c1e42348d515cb27ea02af9ca8ad71f1701a0b01181e11672f
N5 a52818a82d8e6692518d8b806c290e9a55bde0500f964437a9e160b5ea9ff8c2
N5 95b11dc7cf7e2b8c5b1348b6a80c3045727117bf3efd49a1eb379ec337aabbb0
N5 1d439cf940b53f798cef7aa453a685e365ca35a1887e88674a0d138bda636502
N5 1804a39b6a710650d82f6d3c3d039fde4166816b0e5f1e9f25482c697924fcd8
N5 6ed8fe116d976458c3708e805b74b40bdb6d89a34420195d847fd06bf982e370
N5 2c903405fb74453bcf65283c2d03e5c8c8b4405e2486e2fb484397ec64670dc1
N5 7f483803cfe6e0783b7b02119386a94f572e243a0f3e6d2d3a8c4a345a88bc04
N5 2418f547e123ef20630e21985e3a10d62149ea8444e5cc02be9cbd93f699271a
N5 5a5304fa5e23d54bd6bf8ab335a949ff32b71c683689b5f600260baded750a89
N5 136e7f0fb15264adf8086365fc797c68308fbef13394ed30fec38b09486c8d2b
N5 03c0a6f0216070eb910a1d1e6b5ef122e06b52f382df45088621ccff83bbd219
N5 20cc257bf2f3ed4f2a3cdb7337ec3afb615d1e5a98e73a963121e3f172ff9cde
