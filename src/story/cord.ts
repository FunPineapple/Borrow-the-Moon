import {Vector3} from 'three'
import {roadX,roadY} from '../layout'
import type {Story} from '../api'

/** Centre of the red rag on the messenger line, at a terrier's reach. */
export const peg=new Vector3(roadX(-46)-1.05,roadY(-46)+.345,-45.94)
export const waitingForPip=(s:Story)=>s.lit[0] && !s.lit[1] && s.pipLine<0
