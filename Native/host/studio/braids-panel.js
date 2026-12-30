// Sound controls in the order of the original Braids menu, without display setup.
const scales='Off|Semitones|Ionian|Dorian|Phrygian|Lydian|Mixolydian|Aeolian|Locrian|Blues major|Blues minor|Pentatonic major|Pentatonic minor|Folk|Japanese|Gamelan|Gypsy|Arabian|Flamenco|Whole tone|Pythagorean|Eb quarter|E quarter|EA quarter|Bhairav|Gunakri|Marwa|Shree|Purvi|Bilawal|Yaman|Kafi|Bhimpalasree|Darbari|Rageshree|Khamaj|Mi Mal|Parameshwari|Rangeshwari|Gangeshwari|Kameshwari|Pa Kafi|Natbhairav|M Kauns|Bairagi|B Todi|Chandradeep|Kaushik Todi|Jogeshwari'
const off='Off|On',intensity='Off|1|2|3|Full'
export const braidsSpec=[
 [0,'FM destination',0,'Pitch|META · model'],
 [1,'Resolution',6,'2-bit|3-bit|4-bit|6-bit|8-bit|12-bit|16-bit'],
 [2,'Sample rate',6,'4 kHz|8 kHz|16 kHz|24 kHz|32 kHz|48 kHz|96 kHz'],
 [3,'Trigger source',0,'External|External + pitch'],
 [4,'Trigger delay',1,'None|1|2|3|4|5|6'],
 [5,'AD attack',0,null,0,15],[6,'AD decay',5,null,0,15],
 [7,'AD pitch',0,null,0,15],[8,'AD timbre',0,null,0,15],
 [9,'AD colour',0,null,0,15],[10,'AD amplitude',0,off],
 [11,'Pitch range',0,'External|Free|Extended|440 Hz|LFO'],
 [12,'Octave',2,'−2|−1|0|+1|+2'],
 [13,'Scale',0,scales],[14,'Root',0,'C|Db|D|Eb|E|F|Gb|G|Ab|A|Bb|B'],
 [15,'VCO flatten',0,off],[16,'VCO drift',0,intensity],[17,'Signature',0,intensity]
]

export const braidsJacks=['Trigger','V/oct','FM','Timbre','Colour']
const cvSource='Open|Left|Right|Gate|LFO|DC'
braidsSpec.push(
 [18,'Engine',0,'Firmware|Studio 13'],
 [19,'Fine',0,null,-1],[20,'Timbre modulation',.5,null,-1],
 [21,'Trigger',0,'Strike|Open|Gate|Left|Right'],
 [22,'V/oct',0,cvSource],[23,'FM',4,cvSource],
 [24,'Timbre CV',0,cvSource],[25,'Colour CV',0,cvSource],
 [26,'Pitch DC',0,null,-80,80],[27,'FM DC',0,null,-80,80],
 [28,'Timbre DC',0,null,-80,80],[29,'Colour DC',0,null,-80,80]
)
export function braidsVisible(p,i){
 if(i<=18)return true
 if(p.extras[18])return false
 return i<26||p.extras[i-4]===5
}
export function braidsDisplay(p,i){
 if(i>=26&&i<=29)return (p.extras[i]/10).toFixed(1)+' V'
 if(i===19)return Math.round(p.extras[19]*100)+' ct'
 return null
}
