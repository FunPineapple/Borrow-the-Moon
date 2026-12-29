export interface Landing {
  positions:number[]
  colors:number[]
  uv:number[]
  alloy:number[]
  indices:Faces|number[]
  seams?:number[]
}

/** Append a triangle or a quad. The rain caps also rewind to the start
 * of their stock collars. Keep full-width addresses until every fitting
 * is in place, then choose the permanent index width for the whole mesh. */
export class Faces {
  private data:Uint32Array
  length=0
  constructor(reserve:number){this.data=new Uint32Array(reserve)}
  push(a:number,b:number,c:number):void
  push(a:number,b:number,c:number,d:number,e:number,f:number):void
  push(a:number,b:number,c:number,d?:number,e?:number,f?:number){
    const k=this.length
    if(k+6>this.data.length){
      const next=new Uint32Array(Math.max(k+6,this.data.length*2))
      next.set(this.data)
      this.data=next
    }
    this.data[k]=a
    this.data[k+1]=b
    this.data[k+2]=c
    if(d!==undefined){
      this.data[k+3]=d
      this.data[k+4]=e!
      this.data[k+5]=f!
    }
    this.length=k+(d===undefined?3:6)
  }
  values(){return this.data.subarray(0,this.length)}
}
