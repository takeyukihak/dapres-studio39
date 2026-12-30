// Rack-only signal adapters. Routing is independent of which panel is visible.
import {randomPorts,randomPrepare,randomSend,randomApply,randomRestore} from './rack-random.js'
export const rackBank={
 marbles:{ports:randomPorts,prepare:randomPrepare,send:randomSend,apply:randomApply,restore:randomRestore}
}
import {triggerPorts,triggerPrepare,triggerSend,triggerApply,triggerRestore} from './rack-trigger.js'
rackBank.peaks=rackBank.branches={ports:triggerPorts,prepare:triggerPrepare,send:triggerSend,apply:triggerApply,restore:triggerRestore}
import {levelPorts,levelPrepare,levelSend,levelApply,levelRestore} from './rack-level.js'
rackBank.frames=rackBank.streams={ports:levelPorts,prepare:levelPrepare,send:levelSend,apply:levelApply,restore:levelRestore}
import {avrBank} from './rack-avr.js'
rackBank.edges=rackBank.grids=avrBank
import {yarnsBank} from './rack-yarns.js'
rackBank.yarns=yarnsBank
