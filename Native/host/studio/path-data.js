// Each step points to the actual performance control (0 note, 1 tempo,
// 2–5 panel, 6 extension). Drawings are explanatory, never scope data.
export const paths={
 plaits:[
 ['Pitch',0,'period','A higher note shortens each cycle. Pick an engine to change how that cycle is made.'],
 ['Engine',2,'partials','Harmonics changes the source. In Additive it redistributes energy across partials.'],
 ['Gate',5,'tail','A trigger opens the low-pass gate on many engines. Decay sets how long it rings.']],
 braids:[
 ['Pitch',0,'period','Pitch sets the oscillator’s rate. Quantization can snap the result to a scale.'],
 ['Shape',2,'fold','Timbre acts inside the chosen oscillator. In Swarm it changes the spread of the voices.'],
 ['Colour',3,'partials','Colour changes a second property of the sound. Its role follows the selected model.']],
 elements:[
 ['Excite',3,'burst','The exciter feeds energy into the resonator. Choose a bow, breath, a strike or a combination.'],
 ['Body',2,'modes','Geometry changes the pattern of resonances. A new strike can excite many modes at once.'],
 ['Decay',5,'tail','The resonator keeps vibrating after excitation. Damping changes how quickly energy leaves it.']],
 clouds:[
 ['Read',2,'buffer','Position chooses where to read in a rolling buffer. Freeze stops new samples entering.'],
 ['Slice',3,'grains','Size sets the duration of each grain. Longer grains retain more of the source.'],
 ['Overlap',4,'overlap','Turn Density away from the centre to schedule more grains. Overlapping grains add together.']],
 beads:[
 ['Time',2,'grainRead','Time sets the starting age of a grain. Yellow traces its path in a full buffer. Size below one third reverses it.'],
 ['Window',4,'grainShape','Shape moves the peak of one grain. The curve uses Size before modulation. Even a short grain gets a 10 ms release.'],
 ['Seed',5,'grainRate','Base rate with Seed high. Left of centre is periodic, right is randomized. The middle stops automatic events.']],
 warps:[
 ['Drive',4,'drive','Drive controls the first input. Bring up the second to hear the two signals interact.'],
 ['Combine',2,'cross','The main control selects how the two sources interact. Shift modes move their spectrum.'],
 ['Timbre',3,'fold','Timbre acts inside the selected algorithm, changing the resulting tone.']],
 peaks:[
 ['Clock',1,'clock','The clock supplies a common time base. Individual trigger divisions separate the channels.'],
 ['Voice A',2,'tail','The first trigger starts channel A. Independent mode gives each channel its own processor.'],
 ['Voice B',4,'tail','Channel B follows its own settings. Offset delays its trigger relative to the first channel.']],
 grids:[
 ['Locate',2,'grid','East and North locate a pattern between stored rhythms on a two-dimensional map.'],
 ['Density',4,'threshold','Higher density lets weaker events through, filling the gaps between strong hits.'],
 ['Clock',1,'clock','The internal clock advances the three rows. Short monitor sounds make each gate audible.']],
 branches:[
 ['Pulse',1,'clock','Each rising edge asks the gate to make a choice. A held gate makes no new choice.'],
 ['Decide',2,'fork','Chance A sets the probability of a branch. Toggle mode uses the decision to change sides.'],
 ['Route',3,'fork','The second channel makes a separate choice. Coupling can bias it with the first result.']],
 edges:[
 ['Period',0,'period','Pitch determines how often the oscillator timers wrap.'],
 ['Pulse',2,'pulse','The first three timers alternate between two levels. Each has its own pulse width.'],
 ['Voice IV',5,'steps','The fourth voice uses a digital oscillator. Its selected shape joins the three pulses.']],
 stages:[
 ['Rise',2,'slope','A gate starts a group of segments. A ramp moves toward a target over time.'],
 ['Hold',4,'steps','A hold keeps its value until the next segment. A loop can send playback back to an earlier stage.'],
 ['Fall',5,'tail','The final segment shapes the return. The monitor can map the same contour to pitch.']],
 frames:[
 ['Locate',2,'buffer','Frame selects a point between stored sets of four gains.'],
 ['Blend',3,'cross','In Orbit, depth controls travel across keyframes. Each channel follows its own interpolation curve.'],
 ['Mix',4,'sum','Four gains scale the inputs before the mix. The view follows gains before the final sum.']],
 streams:[
 ['Detect',2,'threshold','The selected processor measures or shapes a control signal for each channel.'],
 ['Shape',3,'tail','The control signal moves gain or filter response. The two channels can follow different sources.'],
 ['Mix',6,'sum','Parallel restores part of the dry attack. Disable the extension to hear the processed pair alone.']],
 yarns:[
 ['Root',0,'period','A root note sets the starting frequency. The other voices are intervals above it.'],
 ['Interval',2,'partials','Moving the second voice changes its pitch relationship to the root.'],
 ['Tune',6,'cross','Intonation moves the voices toward ratios that depend on which notes are sounding.']],
 tides:[
 ['Slope',2,'slope','Slope divides the cycle into a rise and a fall. The high and low flags follow the turning points.'],
 ['Bend',3,'bend','Shape bends each ramp while preserving the cycle length.'],
 ['Smooth',4,'fold','Smoothness removes sharp edges at one end and folds the curve at the other.']],
 tides2:[
 ['Shape',2,'bend','A common ramp drives the four outputs. Shape changes how each output moves between its extremes.'],
 ['Shift',3,'phase','Shift separates the four outputs. The selected mode sets whether phase, frequency, gates or level changes.'],
 ['Pair',4,'sum','Select a pair to monitor. The individual outputs remain available to the patch cables.']],
 rings:[
 ['Excite',5,'pluck','A strike puts energy into the resonator. Position changes which modes the strike can reach.'],
 ['Modes',2,'modes','Structure moves the resonances relative to one another. Listen for the spacing between partials.'],
 ['Decay',4,'tail','Each mode loses energy at its own rate. Longer decay lets consecutive strikes overlap.']],
 marbles:[
 ['Clock',2,'fork','T2 carries the clock. Bias shapes how events fall on T1 and T3 in the selected model.'],
 ['Voltage',3,'steps','The X section draws new voltages on clock edges. Spread changes the range of those draws.'],
 ['Memory',5,'loop','Length sets the memory cycle. At full replay, the same decisions come back on each turn.']],
 blades:[
 ['Cutoff I',2,'filter','Filter I changes which frequencies pass. Resonance emphasises a narrow region near cutoff.'],
 ['Route',4,'cross','Route one source through two filters or blend their outputs. The second cutoff shapes the result.'],
 ['Cross FM',6,'fold','Cross FM feeds the outputs into the opposite cutoffs. Disable the extension for the normal routing.']],
 ripples:[
 ['Input',0,'period','The audition source feeds the filter. A cable on an input replaces its local signal.'],
 ['Cutoff',2,'filter','Low-pass passes frequencies below cutoff. High-pass keeps the band above it.'],
 ['Peak',3,'peak','Resonance feeds the filter back into itself and lifts the band near cutoff.']],
 shelves:[
 ['Bass',2,'shelf','The low shelf changes the broad band below its corner frequency. Centre is flat.'],
 ['Peaks',3,'peak','Each middle band lifts or cuts around one frequency. A higher Q narrows the band.'],
 ['Treble',5,'shelf','The high shelf changes the band above its corner. Drag a point on the response plot to tune it.']],
 blinds:[
 ['Signal',0,'period','An open signal jack supplies a positive reference. Patch a source to scale a changing voltage.'],
 ['Invert',2,'invert','Below the centre, gain reverses polarity. At the centre the unmodulated signal cancels.'],
 ['Cascade',3,'sum','An unpatched output passes its sum to the next channel. Taking the output breaks that path.']],
 shades:[
 ['Scale',2,'invert','The first channel scales its input. In bipolar mode, the left half of the travel inverts it.'],
 ['Add',3,'sum','An unpatched output adds its voltage to the next channel.'],
 ['Offset',4,'shelf','With no input patched, a channel can add a constant voltage to the sum.']],
 veils:[
 ['Signal',0,'period','The test signal or a patched input enters a voltage-controlled amplifier.'],
 ['Gain',2,'drive','The gain control and CV set how much signal passes. Response curves change sensitivity.'],
 ['Cascade',3,'sum','Unpatched outputs accumulate through the four channels until a cable takes the sum.']],
 kinks:[
 ['Sign',2,'invert','Inversion reverses polarity. Rectification removes or flips the negative half of a signal.'],
 ['Logic',3,'cross','The two logic outputs follow the larger and smaller inputs at each instant.'],
 ['Hold',5,'steps','At a trigger the circuit captures one voltage and holds it until the next trigger.']],
 links:[
 ['Copy',2,'split','A buffered multiple sends the same signal to three destinations.'],
 ['Sum',3,'sum','The second section adds two signals, then sends the result to two outputs.'],
 ['Mix',5,'cross','The third section scales and combines three inputs into a single output.']],
 ears:[
 ['Contact',2,'burst','A tap excites the simulated contact pickup. Gain sets the level of the amplified signal.'],
 ['Follow',3,'tail','The envelope follows the size of the signal. Attack and release determine how quickly it moves.'],
 ['Gate',5,'threshold','The gate rises when the envelope crosses a threshold. Raise it to reject softer taps.']],
 volts:[
 ['Supply',2,'shelf','Volts is a power accessory. The virtual source supplies a constant five volts to a patch.'],
 ['Test',3,'period','This reference tone is a separate listening aid. The original adapter produces no audio.'],
 ['Drift',6,'phase','Drift makes small pitch differences audible in the reference tone.']]
}
export const multiPath=[
 ['Clock',1,'clock','The clock advances arpeggios and sequences. Keys can also drive the outputs directly.'],
 ['Pitch',5,'steps','A MIDI note becomes a pitch voltage. Layout assigns voices to the four physical output pairs.'],
 ['Gate',1,'pulse','A gate marks the note duration. Pair it with a pitch voltage to drive another instrument.']]

const stretch=[
 ['Read',2,'buffer','Position selects a point behind the write head. A trigger sweeps back towards that point.'],
 ['Align',3,'overlap','Two overlapping windows search for a close waveform match. Size changes their duration.'],
 ['Pitch',0,'period','Transpose changes the speed inside each window. Overlap lets the source keep its own pace.']]
const loopDelay=[
 ['Read',2,'buffer','Position sets delay time. With Freeze on, it places the loop inside the recording.'],
 ['Loop',3,'loop','Freeze holds the buffer. Size now changes the loop length. A trigger restarts the loop.'],
 ['Filter',5,'partials','Texture filters the delayed sound. Move left for a low-pass response and right for high-pass.']]
const spectral=[
 ['Warp',3,'partials','Size redistributes energy between frequencies. The centre leaves the frequency map intact.'],
 ['Refresh',4,'steps','Higher Density replaces more of each stored spectrum. Moving away from centre also randomizes phase.'],
 ['Quantize',5,'steps','Texture quantizes spectral amplitudes. Compare the input and output traces to hear which components survive.']]
const shift=[
 ['Shift',2,'period','Algorithm moves every frequency by the same number of hertz. Centre stops the shift.'],
 ['Balance',3,'cross','Timbre blends the upper and lower sidebands in complementary proportions on Main and Aux.'],
 ['Feedback',4,'loop','Drive A returns part of the shifted signal to the input. Drive B blends dry and wet.']]
const externalShift=[
 ['Phase',2,'phase','Input 1 supplies the external carrier. Algorithm rotates its phase before it meets input 2.'],...shift.slice(1)]
const ouro=[
 ['Tune',2,'period','Coarse tunes the first oscillator. The other five follow its frequency through their ratio controls.'],
 ['Partials',4,'partials','Trim five amplitudes together. Out 1 carries the sum. Outs 2 to 6 carry individual oscillators.'],
 ['Ratios',5,'modes','Tuning trims the five ratios. Gates reset individual decays. Open gates let the partials ring continuously.']]
const single=[
 ['Slider',2,'slope','The first slider controls the channel. The segment type and loop setting determine its function.'],
 ['Knob',3,'bend','The upper knob sets shape, glide or duration. A loop lets the channel run repeatedly.'],
 ['Scan',4,'phase','CV A moves the first slider over time. Its neutral position is 62%. The CV jack can add a second signal.']]
// A panel setting predicts a target, not the running processor's state.
// jack normals, CV, Orbit and entry/exit hysteresis remain in the scope.
const delayTime=['Time',2,'tapTime','Time selects 1 to 16 base periods. Yellow shows the crossfade between neighbours. The buffer caps the delay.']
const sliceTime=['Slice',2,'tapSlice','Freeze loops a slice. Time chooses its position. This example fits eight slices. Density changes how many fit.']
const tapShape=['Shape',4,'tapShape','One tap over one cycle, before mixing. Shape moves from flat to an early peak, then a late one.']
const sliceShape=['Shape',4,'tapFrozen','Freeze shapes two reads of one slice. Yellow starts first. Silver starts halfway through and peaks near Shape 60%.']
const freePeriod=['Period',5,'tapFree','With Seed locked and unpatched, centre gives the longest period. To the right a second tap runs at 77% of it.']
const clockPeriod=['Ratio',5,'tapRatio','Density selects a fraction of the Seed interval, from 1/16 to the full interval. The dots show the crossfade.']
const waveTime=['Wave',2,'waveMix','Time blends neighbouring waves in a bank of 16. Feedback selects the bank. Yellow shows the blend weights.']
const waveShape=['Window',4,'grainShape','Shape sets the wet grain envelope before modulation. Freeze holds its level while the oscillator keeps running.']
const divider=['Divide',5,'grainDivide','Left divides the Seed clock by 1 to 16. Right sets the chance of passing each pulse. Height shows the nominal fraction passed.']
const manual=['Seed',5,'grainRate','The centre triggers on Seed presses or rising edges. Hold Seed for regular pulses on the left or random ones on the right.']
function beadsPath(p){
 const source=p.extras?.[9],seed=p.extras?.[10]||0
 // Forced Delay sets Size to 1. In Auto the processor enters above .99,
 // takes about 1.5 s from fully granular, and stays active down to .98.
 if(source===1||(source!==2&&p.v[1]>.99))return [
  p.freeze?sliceTime:delayTime,p.freeze?sliceShape:tapShape,seed?clockPeriod:freePeriod]
 const [time,shape,rate]=paths.beads
 return [source===2?waveTime:time,source===2?waveShape:shape,seed===5?divider:seed?manual:rate]
}
export function signalPath(p){
 if(p.id==='beads')return beadsPath(p)
 if(p.id==='clouds')return [null,stretch,loopDelay,spectral][p.mode]
 if(p.id==='warps'&&p.mode>=4)return p.mode===4?externalShift:shift
 if(p.id==='stages')return p.extras[0]===2?ouro:p.stages?.n===1?single:null
}
