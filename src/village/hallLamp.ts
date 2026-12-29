// No. 13, in the doorway frame. The wall light, visitor shadows and
// the moving leaf all project through the same plane at the hinge pins.
export const hallLamp={x:-1.10,y:1.43,z:-2.60} as const
export const pinZ=.176
export const lampDepth=pinZ-hallLamp.z
export const lampGLSL=`vec3(${hallLamp.x.toFixed(4)},${hallLamp.y.toFixed(4)},${hallLamp.z.toFixed(4)})`

export function atPins(x:number,z:number){
  return hallLamp.x+(x-hallLamp.x)*lampDepth/(z-hallLamp.z)
}

// At full travel the left stop takes over from the receding latch.
// The right stile still masks the edge of the opening on its side.
export const leftStop=atPins(-.356,.121)
export const rightStop=Math.min(.376,atPins(.356,.121))

// Reference throw from the lamp to the middle of the stone sill.
export const sillRange=Math.hypot(.90*hallLamp.x,.86*(hallLamp.y-.241),.88*lampDepth)
