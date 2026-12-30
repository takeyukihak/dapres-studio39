// D’APRÈS · Performance studies 19–28. GPL-3.0-or-later.
// A second, independent instrument receives a performance patch. These
// conductors never edit the source instrument, its cables or the saved trace.
// All delay storage and state belong to one create() invocation.
const unit = x => Math.max(0, Math.min(1, x))
const turn = 2 * Math.PI
function draw(h, level) { h.ink[h.index] = unit(level) }
function port(c, k) {
  c.occupied[k] = 1
  return k * 48
}
function cv(c, k, v) {
  const a = port(c, k)
  c.jack.fill(v, a, a + 48)
}
function tap(buffer, pos) {
  const index = Math.floor(pos), mask = buffer.length - 1
  const a = buffer[index & mask]
  return a + (pos - index) * (buffer[(index + 1) & mask] - a)
}
function contour(trace, phase) {
  const i = Math.floor(phase), t = phase - i, a = trace[i & 31]
  return a + t * (trace[(i + 1) & 31] - a)
}

export const circuit28 = {
  blades: {
    name: 'Countercut', x: 'Separation', y: 'Exchange', unit: 'Hz',
    lead: 'Sweep right to pull two cutoffs apart. Move up and let each filter chew on the other’s last attack.',
    design: 'The slope of the saved gesture steers the main crossfader. A pair of short memories sends opposite filter outputs back through the two inputs with opposite signs. Each return is bounded before the drive stage. The readout follows filter I.',
    create() {
      const a = new Float32Array(32768), b = new Float32Array(32768)
      let write = 0, spread = 0, route = .5, amount = 0
      return h => {
        const {wet:w, dry:d, x, y, trace:t, index:n} = h
        const c = w.circuit, j = c.jack, v = w.p.v
        const slope = t[n] - t[(n - 3) & 31]
        spread += .085 * ((x - .27) * 3.1 + slope * .95 - spread)
        route += .13 * (unit(.17 + t[n] * .61 + slope * .65) - route)
        amount += .06 * (y - amount)
        v[0] = unit(v[0] - spread * .089)
        v[2] = unit(v[2] + spread * .089)
        v[1] = unit(.23 + .66 * v[1] + .13 * route)
        v[3] = unit(.20 + .7 * v[3] + .18 * (1 - route))
        w.p.extras[6] = route
        const A = port(c, 0), B = port(c, 1)
        for (let i = 0; i < 48; i++) {
          const k = write + i
          j[A+i] = 4.2 * d.inputs[0][i] - amount * 2.4 * Math.tanh(.28 * b[(k-7200)&32767])
          j[B+i] = 3.8 * d.inputs[1][i] + amount * 2.8 * Math.tanh(.32 * a[(k-11100)&32767])
        }
        w.block()
        for (let i=0; i<48; i++) {
          a[(write+i)&32767] = c.raw[1][i]
          b[(write+i)&32767] = c.raw[2][i]
        }
        write = (write + 48) & 32767
        draw(h, route)
        h.value = Math.round(w.info[0])
      }
    }
  },

  ripples: {
    name: 'Rain Debt', x: 'Drops', y: 'Ring', unit: 'pings',
    lead: 'Move right to collect faster drops. Raise the resonance until a ringing note holds back the next drop.',
    design: 'Each cell adds a fraction of an excitation to a reservoir. The band-pass output delays a new ping while it rings. A timeout releases the waiting impulse, up to one per 95 ms during sustained ringing. The low-pass output carries the result.',
    create() {
      let debt = 0, env = 0, age = 200, charge = 0, tune = 0, count = 0
      return h => {
        const {wet:w, x, y, trace:t, index:n} = h
        const c = w.circuit, v = w.p.v, a = port(c, 0)
        if (!h.index && h.time % 2000 === 0) count = 0
        const mass = t[n]
        debt = Math.min(2, debt + (.0017 + x * .021) * (.33 + mass * 1.27))
        const free = env < .03 + .09 * (1-y) || age >= 95
        if (h.hit || (debt >= 1 && age > 23 && free)) {
          charge = (h.hit ? 3.9 : 2) + 3 * mass
          tune = 1.8 * (t[(n+3)&31] - .5) - .36 * x
          debt = Math.max(0, debt-1)
          age = 0
          count++
        }
        age++
        v[0] = unit(.79*v[0] + .075 + tune*.10)
        v[1] = .31 + .21*v[1] + .36*y
        v[2] = .23 + .32*v[2]
        for (let i=0; i<48; i++) {
          c.jack[a+i] = charge + .68*h.dry.inputs[0][i]
          charge *= .926
        }
        w.block()
        let total = 0
        for (let i=0; i<48; i++) total += Math.abs(c.raw[1][i])
        env += .18 * (total / 48 - env)
        draw(h, Math.max(debt*.43, env*.9))
        h.value = count
      }
    }
  },

  shelves: {
    name: 'Carbon Paper', x: 'Band shift', y: 'Emboss', unit: 'dB',
    lead: 'Move right to print the bass into a higher band. Move up to hear the previous phrase carve holes in the next one.',
    design: 'Four measurements come from the low, two band-pass and high taps ahead of the EQ gains. A 32-cell circular memory stores their share of the signal. The strongest band cuts itself and boosts its displaced copy, weighted by the saved contour. The meter shows the largest requested change.',
    create() {
      const slots = new Float32Array(128), level = new Float64Array(4)
      const applied = new Float64Array(4), ports = [3,2,5,4]
      let last = -1, frames = 0
      return h => {
        const {wet:w, dry:d, x, y, index:n, trace:t} = h
        const c = w.circuit, raw = d.circuit.raw
        if (last !== n) {
          if (last >= 0) {
            const total = level[0]+level[1]+level[2]+level[3]+1e-7
            for (let k=0; k<4; k++) slots[4*last+k] = level[k]/total
          }
          level.fill(0)
          frames++
          last = n
        }
        for (let k=0; k<4; k++) {
          const arr = raw[ports[k]]
          for (let i=0; i<48; i++) level[k] += Math.abs(arr[i])
        }
        const offset = 4*((n-(frames<=32 ? 1 : 32))&31)
        const row = 1+2*x, hop = Math.floor(row), frac = row-hop
        let peak = 0
        for (let k=0; k<4; k++) {
          const src = slots[offset+((k-hop)&3)]*(1-frac) + slots[offset+((k-hop-1)&3)]*frac
          const shift = (src - slots[offset+k]) * (5+24*y) * (.5+t[n])
          applied[k] += .072 * (shift-applied[k])
          peak = Math.max(peak, Math.abs(applied[k]))
          cv(c, 4+2*k, applied[k]/3)
        }
        w.block()
        draw(h, peak/18)
        h.value = Math.round(peak*10)/10
      }
    }
  },

  blinds: {
    name: 'Compass', x: 'Bearing', y: 'Refraction', unit: 'deg',
    lead: 'Move right to turn the stereo image through a half circle. Lift to bend it wherever the last gesture changed direction.',
    design: 'Four bipolar multipliers form a rotation matrix. Two cascaded sums produce its left and right projections. The signed slope of the contour and the measured correlation of the input pair bend the angle. Analogue gain and loading keep the rotation approximate.',
    create() {
      let angle = 0, dot = 0, energy = .01
      return h => {
        const {wet:w, dry:d, x, y, index:n, trace:t} = h
        const c = w.circuit, v = w.p.v
        const bend = t[n] - t[(n-2)&31]
        angle += .078 * (Math.PI * (x-.5 + y*(bend+.24*dot/energy)) - angle)
        const cs = Math.cos(angle), sn = Math.sin(angle)
        const a = port(c,0), b = port(c,1), e = port(c,2), f = port(c,3)
        let ds = 0, es = .0001
        for (let i=0; i<48; i++) {
          const l = d.inputs[0][i]*5, r = d.inputs[1][i]*5
          c.jack[a+i] = c.jack[e+i] = l
          c.jack[b+i] = c.jack[f+i] = r
          ds += 2*l*r
          es += l*l+r*r
        }
        dot += .025 * (ds-dot)
        energy += .025 * (es-energy)
        for (let i=0; i<4; i++) v[i] = .5 + .16*(v[i]-.5)
        cv(c,4,4.8*cs); cv(c,5,-4.8*sn)
        cv(c,6,4.8*sn); cv(c,7,4.8*cs)
        w.block()
        draw(h, .5+.5*sn)
        h.value = Math.round(angle*180/Math.PI)
      }
    }
  },

  shades: {
    name: 'Missing Middle', x: 'Spacing', y: 'Erase', unit: 'ms',
    lead: 'Push right to widen the space between three copies. Move up to subtract the middle one. Listen for the partials that slip through.',
    design: 'Three attenuverters take equally spaced readings of one signal. At full erasure the outer gains approach one half each and the centre gain approaches minus one. Their sum rejects steady and locally linear passages. Earlier attacks stretch the spacing.',
    create() {
      const memory = new Float32Array(8192)
      let head = 0, gap = 50, depth = 0
      return h => {
        const {wet:w, dry:d, x, y, trace:t, index:n} = h
        const c = w.circuit, v = w.p.v
        w.p.wires.monitor[0] = w.p.wires.monitor[1] = 2
        const target = 15 + 750*x*x*(.48+t[n])
        const speed = (target-gap)*.028/48
        depth += .055*(y-depth)
        v[0] = .68+.07*depth
        v[1] = .72-.72*depth
        v[2] = .68+.07*depth
        const a = port(c,0), b = port(c,1), f = port(c,2)
        for (let i=0; i<48; i++) {
          const source = memory[head] = 4.2*d.inputs[0][i]
          c.jack[a+i] = source
          c.jack[b+i] = tap(memory,head-gap)
          c.jack[f+i] = tap(memory,head-2*gap)
          head = (head+1)&8191
          gap += speed
        }
        w.block()
        draw(h, gap/1140)
        h.value = Math.round(gap/4.8)/10
      }
    }
  },

  veils: {
    name: 'One Breath', x: 'Stagger', y: 'Rivalry', unit: 'voice',
    lead: 'Move right to stagger the four breaths. Slide up until one voice takes the air from the other three.',
    design: 'Each VCA reads the same contour from a different starting point. Raising rivalry concentrates a fixed share of control voltage on the strongest reader. Four short audio memories separate their attacks. Each pair returns through a cascaded output.',
    create() {
      const a = new Float32Array(16384), b = new Float32Array(16384)
      const gains = new Float32Array(4), weights = new Float32Array(4)
      let control = 0
      let head = 0
      return h => {
        const {wet:w, dry:d, x, y, index:n, trace:t} = h
        const c = w.circuit
        let sum = 0, leader = 0
        for (let k=0; k<4; k++) {
          weights[k] = Math.pow(.21+contour(t,n-k*(.62+6.25*x)-k*k*.13),1+8*y*y)
          sum += weights[k]
          if (weights[k] > weights[leader]) leader = k
          port(c,k)
        }
        for (let k=0; k<4; k++) {
          gains[k] += .13*(weights[k]/sum-gains[k])
          if (!h.complement) cv(c,k+4,9*gains[k])
        }
        if (h.complement) {
          // One control, copied to the two leading jacks. II and IV stay
          // physically open. The same normal as the rack supplies their CVs.
          const tNow = contour(t, (h.time % 2000) * .016)
          const target = 5*(1 - (x + 2*x*(1-x)*y*(tNow-.5)))
          if (!h.time) control = target
          const increment = (target-control)/48
          const u = port(c,4), v = port(c,6)
          for (let i=0; i<48; ++i) {
            control += increment
            c.jack[u+i] = c.jack[v+i] = control
          }
        }
        for (let i=0; i<48; i++) {
          a[head] = 5*d.inputs[0][i]
          b[head] = 5*d.inputs[1][i]
          c.jack[i] = a[head]
          c.jack[48+i] = b[(head-3600)&16383]
          c.jack[96+i] = b[(head-8400)&16383]
          c.jack[144+i] = a[(head-13800)&16383]
          head = (head+1)&16383
        }
        w.block()
        if (h.complement) {
          h.value = Math.round(control*100)/100
          const g=c.io.info
          // Both gain paths must really be open for the overlap lamp.
          h.overlap = unit(2*Math.sqrt(Math.max(0,g[0]*g[1]+g[2]*g[3])))
          draw(h,control/5)
        } else {
          draw(h, gains[leader])
          h.value = leader+1
          h.overlap=0
        }
      }
    }
  },

  kinks: {
    name: 'Witness', x: 'Look back', y: 'Verdict', unit: 'V',
    lead: 'Move right to compare the present with a more distant past. Push up to let the last crossing choose which side you hear.',
    design: 'The logic inputs meet a delayed copy. When they cross upwards, the sample-and-hold catches the signal from that instant. Its sign and size favour the maximum or the minimum. A short lockout rejects chatter at the crossing.',
    create() {
      const memory = new Float32Array(16384)
      let head = 0, gap = 320, before = 0, lock = 0, balance = .5, dc = 0
      return h => {
        const {wet:w, dry:d, x, y, index:n, trace:t} = h
        const c = w.circuit
        const change = (26 + x*x*7600*(.35+t[n]) - gap) * .02/48
        for (let k=1; k<=4; k++) port(c,k)
        for (let i=0; i<48; i++) {
          const now = memory[head] = 5*d.inputs[0][i], then = tap(memory,head-gap)
          const delta = now-then
          const cross = before <= 0 && delta > 0 && lock <= 0
          if (cross) lock = 90
          lock--
          c.jack[48+i] = now
          c.jack[96+i] = then
          c.jack[144+i] = now
          c.jack[192+i] = cross ? 5 : 0
          before = delta
          gap += change
          head = (head+1)&16383
        }
        w.block()
        for (let i=0; i<48; i++) {
          balance += .055*(.5+.5*y*Math.tanh(1.8*c.raw[6][i])-balance)
          const value = c.raw[3][i]*balance+c.raw[4][i]*(1-balance)
          dc += .0015*(value-dc)
          w.left[i] = w.right[i] = .58*Math.tanh(.17*(value-dc))
        }
        draw(h, balance)
        h.value = Math.round(100*c.raw[6][47])/100
      }
    }
  },

  links: {
    name: 'Three Addresses', x: 'Reach', y: 'Scatter', unit: 'ms',
    lead: 'Move right to send copies farther away. Move up to space their arrivals according to where the energy fell in the last phrase.',
    design: 'Each buffered output gets its own address in time. Three windows of the contour set the delays from their centres of energy. The left sum pairs the first two arrivals. The right mixer adds all three, so a missing voice can return on one side.',
    create() {
      const lines = [new Float32Array(65536),new Float32Array(65536),new Float32Array(65536)]
      const lag = new Float64Array([48,3600,7400]), goal = new Float64Array(3)
      let head = 0, previous = -1
      return h => {
        const {wet:w, dry:d, x, y, index:n, trace:t} = h
        const c = w.circuit
        w.p.wires.monitor[1] = 5
        if (n !== previous || h.hit) {
          previous = n
          for (let k=0; k<3; k++) {
            let weight = 0, position = 0
            for (let i=0; i<11; i++) {
              const mass = .025 + t[(n+11*k+i)&31]**2
              weight += mass
              position += i*mass
            }
            goal[k] = 48 + (1500+14200*x) * (.12 + .46*k + y*(position/weight*.19-.29+.30*k))
            goal[k] = Math.max(48, goal[k])
          }
        }
        // Use the three real, buffered outputs of the source instance.
        for (let k=0; k<3; k++) {
          const a = port(c,3+k), b = k<2 ? port(c,k+1) : 0
          const change = .78*Math.tanh((goal[k]-lag[k])*.009/(.78*48))
          for (let i=0; i<48; i++) {
            const p = (head+i)&65535
            lines[k][p] = d.circuit.raw[k][i]
            const copy = tap(lines[k],p-lag[k])
            c.jack[a+i] = 1.66*copy
            if (k<2) c.jack[b+i] = .63*copy
            lag[k] += change
          }
        }
        head = (head+48)&65535
        w.block()
        draw(h, lag[2]/53000)
        h.value = Math.round(lag[2]/48)
      }
    }
  },

  ears: {
    name: 'Paper Stylus', x: 'Travel', y: 'Pressure', unit: 'ridges',
    lead: 'Strike once, then drag right to scrape faster. Press higher to dig in. Listen for the stylus catching and running backwards.',
    design: 'The saved contour becomes a surface. Crossing each raised edge excites a pair of short springs tuned from the played note. The simulated preamp envelope reduces the next impulse, and each gate opening sends the stylus back three steps. A high gate skips shallow edges. The contact sound is synthesized.',
    create() {
      let pos = 0, energy = 0, pressure = 0, count = 0, tooth = 0, throwback = 0, lastGate = false
      let u = 0, v = 0, m = 0, l = 0
      return h => {
        const {wet:w, x, y, trace:t} = h
        const c = w.circuit, a = port(c,0)
        const step = (7+106*x*x)*(h.press ? 1.35 : 1)/48000
        const freq = Math.min(1800,365*2**((w.p.note-52)/12))
        const k1 = 2*Math.cos(turn*freq/48000)*.9991
        const k2 = 2*Math.cos(turn*freq*2.677/48000)*.9977
        const env = c.raw[1][47], lifted = c.raw[2][47]>2
        if (lifted && !lastGate) throwback = 3
        lastGate = lifted
        if (h.time % 2000 === 0) count = 0
        pressure += .09*(y-pressure)
        if (h.hit) energy += .85
        for (let i=0; i<48; i++) {
          const old = Math.floor(pos)
          pos += step
          if (Math.floor(pos)!==old) {
            const next = (tooth + (throwback ? -1 : 1)) & 31
            const edge = t[next] - t[tooth]
            tooth = next
            if (throwback) throwback--
            if (edge > (lifted ? .23 : .025) - pressure*.14) {
              energy += (.11+pressure*.68)*(.17+Math.abs(edge)*2)/(1+env)
              count++
            }
            if (pos>=32) pos-=32
          }
          const p = k1*u-.9991**2*v+energy*.046
          const q = k2*m-.9977**2*l+energy*.092
          v=u; u=p; l=m; m=q
          c.jack[a+i] = 2.5*Math.tanh((.24+.53*pressure)*(p+.49*q))
          energy = 0
        }
        w.block()
        draw(h, c.raw[1][47]*.42)
        h.value = count
      }
    }
  },

  volts: {
    name: 'Comma', x: 'Partial', y: 'Deviation', unit: 'cents',
    lead: 'Move right to choose a harmonic. Lift to let the last phrase pull it away from equal temperament. Listen for slow beating.',
    design: 'Volts was a power adapter. This D’APRÈS listening experiment pairs two software test tones. One follows the nearest equal-tempered pitch to a selected harmonic, folded into one octave. The other moves towards its pure ratio and drifts with the saved contour. The meter shows their signed interval.',
    create() {
      let pitch = 0, delta = 0, phase = 0
      return h => {
        const {wet:w, dry:d, x, y, trace:t, index:n} = h
        const harmonic = 3 + Math.round(14*x)
        const ratio = Math.log2(harmonic)%1
        const semis = Math.round(12*ratio)
        const difference = y*((ratio*12-semis)*100 + 23*(t[n]-.5))
        const rate = h.time ? .043 : 1
        pitch += rate*(semis-pitch)
        delta += rate*(difference-delta)
        // Both tones share the exact block-level Studio voltage reference.
        const reference = d.info[0]*5
        w.p.note = d.p.note+pitch+delta/100
        w.block()
        const step = 440*2**((d.p.note+pitch-69)/12+reference-2.5)/48000
        for (let i=0; i<48; i++) {
          phase += step
          phase -= Math.floor(phase)
          const left = .58*Math.tanh(.66*d.p.v[3]*Math.sin(phase*turn))
          const right = w.right[i]
          w.left[i] = .72*left+.28*right
          w.right[i] = .28*left+.72*right
        }
        h.value = Math.round(delta*10)/10
        draw(h, .5+delta/110)
      }
    }
  }
}
