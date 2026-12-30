// Drill indices follow the individual MI fabrication drawings in stencil order.
// Keep repeated diameters explicit: identical drill sizes can be pots or jacks.
const screw=(id,size=9)=>[id,'screw',null,'Mount',{size}]
const lamp=(id,label)=>[id,'led',null,label]
const input=(id,label)=>[id,'in',null,label]
const output=(id,label)=>[id,'out',null,label]
const noCV={detail:'This CV attenuverter has no independent modulation input in Studio.'}
const noFine={detail:'Studio sets pitch in semitones. Independent fine tuning is unavailable.'}
const elementCV={detail:'Bipolar depth. Select the modulation source in Panel.'}
const pitch={detail:'MIDI note 60 gives zero pitch shift.'}

export const voices={
 plaits:[
  screw(0),screw(1),
  // plaits/ui.cc, Ui::Navigate. Buttons have dual or single bank action.
  [2,'button','mode','Model A',{reverse:true}],
  [3,'button','mode','Model B'],
  lamp(4,'Model 1'),
  [5,'knob','note','Frequency'],[6,'knob','v0','Harmonics'],
  lamp(7,'Model 2'),lamp(8,'Model 3'),lamp(9,'Model 4'),lamp(10,'Model 5'),lamp(11,'Model 6'),
  [12,'knob','v1','Timbre'],[13,'knob','v2','Morph'],
  lamp(14,'Model 7'),lamp(15,'Model 8'),
  [16,'trim','e4','Timbre',{detail:'Timbre modulation depth'}],
  [17,'trim','e3','FM',{detail:'Frequency modulation depth'}],
  [18,'trim','e5','Morph',{detail:'Morph modulation depth'}],
  [19,'in','e7','Model'],[20,'in','e11','Timbre'],[21,'in','e9','FM'],[22,'in','e12','Morph'],[23,'in','e10','Harmo'],
  [24,'in','e13','Trig'],[25,'in','e14','Level'],[26,'in','e8','V/oct'],[27,'out','pj0','Out'],[28,'out','pj1','Aux'],
  screw(29),screw(30)
 ],
 braids:[
  screw(0),screw(1),
  // The four tiny drills belong to the display mount. The window is a routed cutout.
  screw(2,5),screw(3,5),
  [[84,77.8,129,40],'screen','mode','Model'],
  [4,'knob','mode','Edit',{detail:'Oscillator model. Further menu settings are in Panel.'}],
  screw(5,5),screw(6,5),
  [7,'knob','e19','Fine',{detail:'Pitch trim in cents.'}],
  [8,'big','note','Coarse'],
  [9,'knob','v2','FM',{detail:'Internal modulation depth. The destination is pitch or META.'}],
  [10,'knob','v0','Timbre'],
  [11,'knob','e20','Modulation',{detail:'Bipolar trim for Timbre CV.'}],
  [12,'knob','v1','Color'],
  ...['Trig','V/oct','FM','Timbre','Color'].map((label,i)=>[13+i,'in','e'+(21+i),label]),
  [18,'out','braid0','Out'],
  screw(19),screw(20)
 ],
 elements:[
  screw(0),screw(1),
  [2,'knob','e5','Contour'],
  [3,'knob','e8','Bow',{detail:'Bow level in Bow and Combined modes.'}],
  [4,'knob','e9','Blow',{detail:'Blow level in Blow and Combined modes.'}],
  [5,'knob','e10','Strike',{detail:'Strike level in Strike and Combined modes.'}],
  [6,'knob','note','Coarse'],
  [7,'knob','e14','Fine',{detail:'Signed quadratic tuning over two semitones in each direction.'}],
  [8,'knob','e15','FM',{detail:'Bipolar frequency depth with a fourth-power response.'}],
  [9,'button','strike','Play',{size:23}],
  [10,'big','e4','Flow'],[11,'big','e3','Mallet'],
  [12,'big','v0','Geometry'],[13,'big','v2','Brightness'],
  lamp(14,'Exciter level'),lamp(15,'Resonator level'),
  [16,'in','e30','V/oct'],[17,'in','e31','FM'],
  [18,'knob','e11','Bow timbre',{detail:'Bow and Combined modes. Exciter shifts all three timbres.'}],
  [19,'knob','e12','Blow timbre',{detail:'Blow and Combined modes. Exciter shifts all three timbres.'}],
  [20,'knob','e13','Strike timbre',{detail:'Strike and Combined modes. Exciter shifts all three timbres.'}],
  [21,'knob','v3','Damping'],[22,'knob','e1','Position'],[23,'knob','e2','Space'],
  ...['Gate','Strength','Blow in','Strike in'].map((name,i)=>[24+i,'in','e'+(32+i),name]),
  ...['Bow timbre','Flow','Blow timbre','Mallet','Strike timbre',
      'Damping','Geometry','Position','Brightness','Space'].map((name,i)=>
      [28+i,'trim','e'+(16+i),name+' CV depth',elementCV]),
  [38,'out','element0','Aux · L'],[39,'out','element1','Main · R'],
  ...['Bow','Flow','Blow','Mallet','Strike','Damp','Geom','Pos','Bright','Space'].map((name,i)=>[40+i,'in','e'+(36+i),name]),
  screw(50),screw(51)
 ],
 clouds:[
  screw(0),screw(1),
  [2,'button','freeze','Freeze',{size:23}],
  lamp(3,'Meter 1'),lamp(4,'Meter 2'),lamp(5,'Meter 3'),lamp(6,'Meter 4'),
  [7,'button','e7','Mode',{detail:'Press for Blend. Hold 1 s for Quality or 4 s for Playback.'}],
  [8,'button','sampleWrite','Write',{detail:'Open the four local sample memories.'}],
  [9,'big','v0','Position'],[10,'big','v1','Size'],[11,'big','note','Pitch',pitch],
  [12,'knob','e6','In gain'],
  [13,'knob','v2','Density'],[14,'knob','v3','Texture'],
  [15,'knob','blend','Blend'],
  [16,'in','e8','Freeze'],[17,'in','e9','Trig'],[18,'in','e10','Pos'],[19,'in','e11','Size'],[20,'in','e12','V/oct'],[21,'in','e13','Blend'],
  [22,'in','e14','In L'],[23,'in','e15','In R'],[24,'in','e16','Dens'],[25,'in','e17','Text'],[26,'out','cloud0','Out L'],[27,'out','cloud1','Out R'],
  screw(28),screw(29)
 ],
 beads:[
  screw(0),screw(1),
  [2,'button','freeze','Freeze',{size:23}],
  [3,'button','e10','Seed',{size:23,detail:'Cycle seed states and clock sources. Pulse length is in Panel.'}],
  [4,'big','v3','Density'],[5,'knob','v0','Time'],[6,'knob','note','Pitch',pitch],
  lamp(7,'Media'),[8,'button','e0','Media'],
  // Beads v51 R43 = feedback, R46 = dry/wet, R62 = reverb.
  [9,'trim','e3','Feed',{detail:'Feedback in input and delay modes. Bank selection in wavetable mode.'}],
  [10,'knob','v1','Size',{detail:'Delay source fixes size at its maximum.'}],
  [11,'knob','v2','Shape'],[12,'trim','e2','Mix',{detail:'Dry/wet mix'}],
  lamp(13,'Feedback assignment'),lamp(14,'Mix assignment'),
  [15,'button','e18','Assign',{detail:'In Firmware hold Assign and turn Feed, Mix or Verb for individual CV depths. Press Seed during Assign to toggle Gate. Drag Assign vertically to edit the selected depth.'}],
  [16,'trim','e4','Verb',{detail:'Reverb amount'}],
  [17,'trim','e14','Time',{detail:'Time scatter offset added to the selected scatter mode.'}],
  [18,'trim','e6','Size',{detail:'Random size depth'}],
  [19,'trim','e7','Shape',{detail:'Random shape depth'}],
  [20,'trim','e8','Pitch',{detail:'Random pitch depth'}],
  lamp(21,'Reverb assignment'),
  input(22,'Assign'),input(23,'Time'),input(24,'Size'),input(25,'Shape'),input(26,'Pitch'),input(27,'Dens'),
  lamp(28,'Input level'),input(29,'In L'),input(30,'In R'),input(31,'Freeze'),input(32,'Seed'),[33,'out','bead0','L'],[34,'out','bead1','R'],
  screw(35),screw(36)
 ],
 warps:[
  screw(0),screw(1),
  // The tricolour LED at drill 2 sits beneath the algorithm knob.
  lamp(2,'Algorithm'),[3,'big','v0','Algorithm',{size:74,detail:'Cross-modulation algorithm or frequency shift amount.'}],
  lamp(4,'Carrier'),[5,'button','mode','Int osc',{detail:'Cycle external and internal carriers in normal and shift modes.'}],
  [6,'knob','v1','Timbre'],
  [7,'trim','v2','Level 1',{detail:'Drive for the external carrier.'}],
  [8,'trim','v3','Level 2',{detail:'Modulator drive'}],
  [9,'in','e3','Level 1'],[10,'in','e4','Level 2'],[11,'in','e5','Algo'],[12,'in','e6','Timbre'],
  [13,'in','e7','1'],[14,'in','e8','2'],[15,'out','warp0','Out'],[16,'out','warp1','Aux'],
  screw(17),screw(18)
 ],
 tides:[
  screw(0),screw(1),
  [2,'button','mode','Mode',{size:28}],lamp(3,'Mode'),lamp(4,'Output level'),
  [5,'big','note','Frequency'],[6,'knob','e6','FM'],
  [7,'button','e0','Range',{size:28}],lamp(8,'Range'),
  [9,'knob','v1','Shape'],[10,'knob','v0','Slope'],[11,'knob','v2','Smoothness'],
  [12,'in','e13','Shape'],[13,'in','e14','Slope'],[14,'in','e15','Smooth'],
  [15,'in','e4','Trig'],[16,'in','e1','Freeze'],[17,'in','e12','V/oct'],[18,'in','e11','FM'],[19,'in','e5','Level'],
  [20,'in','e2','Clock'],[21,'out','tj0','High'],[22,'out','tj1','Low'],[23,'out','tj2','Uni'],[24,'out','tj3','Bi'],
  screw(25),screw(26)
 ],
 tides2:[
  screw(0),screw(1),
  [2,'button','e7','Range',{reverse:true,detail:'Cycle through audio, slow and control ranges.'}],
  lamp(3,'Range'),lamp(4,'Output mode'),[5,'button','mode','Output'],
  [6,'knob','note','Frequency'],lamp(7,'Ramp'),[8,'knob','v0','Shape'],
  [9,'button','e0','Ramp'],
  [10,'knob','e3','Smoothness'],[11,'knob','e1','Slope'],[12,'knob','v1','Shift/level'],
  [13,'trim','e8','Slope'],[14,'trim','e9','FM'],[15,'trim','e10','Smooth'],
  [16,'trim','e11','Shape'],[17,'trim','e12','Shift'],
  input(18,'Slope'),input(19,'FM'),input(20,'V/oct'),input(21,'Smooth'),input(22,'Shape'),input(23,'Shift'),
  lamp(24,'Output 1'),lamp(25,'Output 2'),lamp(26,'Output 3'),lamp(27,'Output 4'),
  [28,'in','e2','Trig'],[29,'in','e4','Clock'],[30,'out','tj0','1'],[31,'out','tj1','2'],[32,'out','tj2','3'],[33,'out','tj3','4'],
  screw(34),screw(35)
 ]
}
