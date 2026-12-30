import {makeRackProcessor} from './rack-machine.js'
registerProcessor('dapres-rack',makeRackProcessor(AudioWorkletProcessor))
