/** Transfer the painter's load to the keeper's back (left) heel. Both
 * soles stay on their gait anchors. The hip moves inside that stance.
 * All inputs are sampled with the wrist, including on a seek or whistle. */
export function purchase() {
  const pose={bend:0,twist:0,back:0,height:0,sway:0,bank:0,nod:0,chin:0}
  return (take:number,cast:number,pull:number,lead:number,load:number,quiet:number,settle:number)=>{
    // Tip the left shoulder down to meet the hanging end. Let the
    // knees keep bending through the grip as the line takes weight.
    const pressure=load*quiet
    const sit=take*pressure
    const catchLine=(take-cast)*pressure
    // The heel takes weight before the back straightens. On the return
    // let the hips move towards the line while the elbow is still bent.
    const drive=pull*pressure
    const shift=lead*pressure
    pose.sway=-.049*take+.025*cast-.009*sit-.016*pull-.012*shift
    // Finish by extending the legs and levelling the shoulders. Pulling
    // farther back here would fold the wrist against the cuff.
    pose.back=.007*take-.029*cast+.067*pull+.019*lead+.019*sit+.018*drive+.014*shift
    pose.height=-.095*settle-.010*cast+.052*pull-.024*(sit-drive)+.018*catchLine-.008*shift
    pose.bend=-.191*take-.139*cast+.381*pull+.025*lead-.036*catchLine+.062*drive
    pose.twist=-.126*take-.073*cast+.306*pull+.024*lead+.042*drive
    pose.bank=.116*take-.050*cast+.028*(sit-drive)-.040*pull-.015*lead+.016*catchLine
    // Keep an eye on the bow while the shoulders turn under the hood.
    pose.nod=-.068*sit+.029*drive+.023*shift
    pose.chin=-.38*pose.bank
    return pose
  }
}
