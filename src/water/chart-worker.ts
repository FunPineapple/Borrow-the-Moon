import { elevations, capillaryField } from './fields'

const coast = elevations()
const waves = capillaryField()
self.postMessage({coast,waves},{transfer:[coast.buffer,waves.buffer]})
