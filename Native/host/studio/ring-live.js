// Model switch adapted from Tom Burns' Rings Live, MIT.
// The Studio panel has a further six string effects and an independent Slack model.
export function ringLiveNext(mode,long){
 if(mode<0||mode>=12)return 0
 const n=mode%6
 if(long)return mode>=6?n%3:mode<3?mode+3:mode+6
 return (mode>=6?6:0)+(n>=3?n-3:(n+1)%3)
}
