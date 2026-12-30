// Order follows yarns/settings.cc. Two raga slots share lookup tables with
// earlier entries (Bageshree uses Kafi, Rasia uses Yaman) in the firmware.
const scales='Equal|Just intonation|Pythagorean|Eb 1/4|E 1/4|EA 1/4|Bhairav|Gunakri|Marwa|Shree|Purvi|Bilawal|Yaman|Kafi|Bhimpalasree|Darbari|Bageshree|Rageshree|Khamaj|Mi Mal|Parameshwari|Rangeshwari|Gangeshwari|Kameshwari|Pa Kafi|Natbhairav|M. Kauns|Bairagi|B. Todi|Chandradeep|Kaushik Todi|Jogeshwari|Rasia|Custom'
const notes='C|C♯|D|E♭|E|F|F♯|G|A♭|A|B♭|B'
export const yarnsSpec=[
 [0,'Tuning system',1,scales],[1,'Root',0,notes],
 [2,'Tuning factor',0,'Off|0|1/8|1/4|3/8|1/2|5/8|3/4|7/8|1/1|5/4|3/2|2/1|Alpha'],
 [3,'Oscillator',0,'Continuous|Gated'],
 [4,'Transpose · st',0,null,-24,24],[5,'Fine · 1/128 st',0,null,-64,63],
 [6,'Portamento',0,null,0,100],[7,'LFO rate',32,null,0,99],
 [8,'Vibrato · st',1,null,0,12],[9,'Mod wheel',0,null,0,127],
 [10,'Pitch bend',0,null,-8192,8191],[11,'Bend · st',2,null,0,24],
 ...notes.split('|').map((name,j)=>[16+j,'Custom '+name+' · 1/128 st',0,null,-128,127])
]
