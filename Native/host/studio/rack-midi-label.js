import {noteName} from './yarns-state.js'
const common={248:'Clock',250:'Start',251:'Continue',252:'Stop',254:'Sense',255:'Reset'}
const kind=['Off','On','Aftertouch','CC','Program','Pressure','Bend']
export function dinLabel(code){
 if(!code)return 'Listening'
 const s=code>>>16,a=code>>>8&127,b=code&127
 if(s>=240)return common[s]||'System'
 const k=(s>>>4)-8
 if(k===0||k===1)return (k===0||!b?'Off ':'On ')+noteName(a)
 return (kind[k]||'Data')+' '+(k===6?a+128*b:a)
}
