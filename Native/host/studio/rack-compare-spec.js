// Q: Which part of this particular patch is the bypass likely to affect?
// A null difference in a chosen window is a legitimate measurement.
const prompts={
 plaits:'Listen for the separation of OUT and AUX in the stereo monitor.',
 braids:'Mirror reflects timbre on alternate strikes. Allow two notes.',
 elements:'The resonator changes geometry on alternate attacks. Try a longer decay.',
 clouds:'Scan moves the read position. Allow time to fill the buffer.',
 beads:'Orbit moves Size and Shape together. Look for the first changed grain.',
 warps:'Exchange rotates the two inputs before modulation.',
 peaks:'Offset delays the second attack. Compare the two channels.',
 grids:'Travel moves across the drum map. Compare the gates and accents.',
 branches:'Channel I changes the probability threshold of II. Try 4 s at full Coupling.',
 edges:'Staircase reduces bit depth in the monitor mix. Check the four outputs separately.',
 stages:'Contour moves the envelope between amplitude and pitch in the monitor.',
 frames:'Crossover blends neighbouring gains. Compare the stereo mix with the jacks.',
 streams:'Parallel blends dry attacks into the monitor. Check the two separate outputs.',
 yarns:'Intonation blends the chord’s equal and history-dependent tuning.',
 tides:'Cycle offset delays the right monitor. The jacks keep their timing.',
 tides2:'Rotation moves the four slope outputs through the stereo field.',
 rings:'The second strike excites the opposite position. Compare Odd and Even.',
 marbles:'Inversion reflects pitch in the monitor. Compare the X and T jacks.',
 blades:'Cross FM sends each filter output to the other cutoff. B also enables any user fold law.',
 ripples:'Compare the two pole responses. B also enables any user VCA law.',
 shelves:'Tilt changes the balance between the low and high bands.',
 blinds:'Polarity wave rotates one bipolar control across four channels.',
 shades:'Null moves the average gain of each cascaded group toward a target.',
 veils:'Headroom scales a group of channels together. Compare its output with each separate channel.',
 kinks:'Held fold multiplies the full wave by the held voltage.',
 links:'Difference moves the second sum from addition toward subtraction.',
 ears:'Transient emphasises attacks. Compare the contact signal and its envelope.',
 volts:'Drift affects a reference tone. The power adapter itself has no audio output.'
}
const multi=p=>p.id==='yarns'&&p.yarns?.enabled
const paired=p=>p.id==='veils'&&p.complement===true
export function compareName(p,row){
 if(paired(p))return p.v[4]>0?'Complement + Headroom':'Complement'
 return multi(p)?'Added intervals':row[3].split(',')[4]
}
export function comparePrompt(n,delay){
 const p=n.p
 if(delay)return 'A uses a straight cable. B delays STRUM by '+n.strumLag+' samples. Pitch keeps its timing.'
 if(paired(p)){
  const gain=p.v[4]>0?' B also applies Headroom at '+Math.round(p.v[4]*100)+'%.':''
  return 'A uses the standard open CV input. B enables Complement. When two inputs share a sum and only one CV is connected, the open CV receives the remainder of 5 V.'+gain
 }
 if(multi(p)){
  const keys=p.yarns.intervals||[]
  return keys.length?'A plays the root alone. B adds '+keys.map(x=>'+'+x).join(', ')+' semitones to locally triggered notes. Incoming DIN notes are unchanged.':'A and B play the root alone. Choose intervals under Voice allocation in the rack to hear a difference.'
 }
 return 'A bypasses the extension. B enables it at '+Math.round(p.v[4]*100)+'%. '+prompts[p.id]
}
