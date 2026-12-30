#include "gen/altbeads.h"
#include "gen/altbraids.h"
#include "gen/altbribe.h"
#include "gen/altclouds.h"
#include "gen/altdub.h"
#include "gen/altframes.h"
#include "gen/altgrids.h"
#include "gen/altlenticular.h"
#include "gen/altmarbles.h"
#include "gen/altovercast.h"
#include "gen/altpadbangers.h"
#include "gen/altpalette.h"
#include "gen/altpeaks.h"
#include "gen/altplaits.h"
#include "gen/altpoly.h"
#include "gen/altrenaissance.h"
#include "gen/altrestrung.h"
#include "gen/altrings.h"
#include "gen/altsegments.h"
#include "gen/altsheep.h"
#include "gen/altstages.h"
#include "gen/altsupercell.h"
#include "gen/altsuperstage.h"
#include "gen/alttides.h"
#include "gen/alttides2.h"
#include "gen/alttwigs.h"
#include "gen/altwarps.h"
#include "gen/altyarns.h"
#include "gen/beads.h"
#include "gen/braids.h"
#include "gen/branches.h"
#include "gen/core.h"
#include "gen/edges.h"
#include "gen/elements.h"
#include "gen/frames.h"
#include "gen/grids.h"
#include "gen/peaks.h"
#include "gen/plaits.h"
#include "gen/stages.h"
#include "gen/streams.h"
#include "gen/tides.h"
#include "gen/tides2.h"
#include "gen/warps.h"
#include "gen/yarns.h"
static JSValue call(JSContext*c,JSValueConst self,int argc,JSValueConst*argv,int magic){
 // Match JS-to-Wasm i32 conversion for negative sentinels such as
 // peaksConfig(channel,-1,...). Direct double-to-u32 casts are not defined for -1.
 static const uint32_t word_masks[]={0u,0u,0u,0u,31u,0u,0u,0u,0u,31u,0u,0u,0u,0u,31u,0u,0u,0u,0u,31u,0u,0u,0u,0u,31u,0u,0u,0u,0u,31u,0u,0u,0u,0u,31u,0u,0u,0u,0u,31u,0u,0u,0u,0u,31u,0u,0u,0u,0u,0u,1u,31u,0u,0u,0u,0u,31u,0u,0u,0u,0u,31u,0u,0u,0u,0u,31u,0u,0u,0u,0u,31u,0u,0u,0u,0u,31u,0u,0u,0u,0u,31u,0u,0u,0u,0u,31u,0u,0u,0u,0u,31u,0u,0u,0u,0u,31u,0u,0u,0u,0u,31u,0u,0u,0u,0u,31u,0u,0u,0u,0u,31u,0u,0u,0u,0u,31u,0u,0u,0u,0u,31u,0u,0u,0u,0u,31u,0u,0u,0u,0u,31u,0u,0u,0u,0u,31u,0u,0u,0u,0u,31u,0u,0u,0u,1u,0u,0u,0u,0u,0u,0u,0u,0u,0u,0u,0u,0u,1u,224u,0u,0u,0u,7u,0u,0u,0u,0u,0u,224u,0u,0u,0u,0u,1u,224u,0u,1u,0u,0u,0u,0u,0u,3u,1u,1u,0u,69u,34u,96u,0u,0u,0u,7u,15u,0u,1u,0u,0u,0u,15u,0u,0u,0u,7u,3u,0u,3u,0u,0u,1u,1u,0u,0u,224u,0u,0u,0u,0u,0u,0u,0u,0u,0u,0u,224u,0u,0u,0u,15u,0u,0u,0u,0u,0u,1u,224u,0u,0u,0u,0u,3u,3u,0u,1u,1u,15u,0u,0u,0u,0u,0u,0u,0u,224u,0u,0u,4095u,1u,0u,15u,31u,224u,0u,0u,0u,0u,3u,0u,0u,1u,0u,259u,0u,0u,1u,0u,224u,0u,0u,0u,0u,0u,0u,0u,0u,0u,0u,0u,1u,1u,0u,1u,0u,7u,14u,224u,1u,1u,0u,0u,0u,0u,0u,0u,0u,0u,0u,0u,0u,224u,0u,0u,0u,0u,0u,31u,0u,0u,0u,0u,0u,224u,0u,0u,0u,0u,0u,0u,0u,63u,3u,1u,224u,0u,0u,0u,0u,0u,0u,0u,0u,0u,0u,0u,0u,224u,0u,0u,0u,0u,224u,63u,1u,1u,0u,3u,7u,0u,3u,1u,3u,15u,15u,0u,1u,1u,0u,0u,0u,1u,1u};
 if((unsigned)magic>=sizeof(word_masks)/sizeof(word_masks[0]))return JS_ThrowInternalError(c,"Invalid DSP export");
 const uint32_t mask=word_masks[magic];
 Host*h=JS_GetContextOpaque(c);double a[32]={0};uint32_t words[32]={0};
 for(int i=0;i<argc&&i<32;i++){
  if(mask&(UINT32_C(1)<<i)){
   if(JS_ToUint32(c,&words[i],argv[i]))return JS_EXCEPTION;
  }else if(JS_ToFloat64(c,&a[i],argv[i]))return JS_EXCEPTION;
 }
 wasm_rt_trap_t trapped=wasm_rt_impl_try();if(trapped)return JS_ThrowInternalError(c,"DSP trap");
 switch(magic){
case 0:w2c_altbeads_0x5Finitialize(h->mods[0]);return JS_UNDEFINED;
case 1:w2c_altbeads_init(h->mods[0]);return JS_UNDEFINED;
case 2:return JS_NewFloat64(c,w2c_altbeads_buffer(h->mods[0]));
case 3:return JS_NewFloat64(c,w2c_altbeads_params(h->mods[0]));
case 4:w2c_altbeads_render(h->mods[0],words[0],words[1],words[2],words[3],words[4]);return JS_UNDEFINED;
case 5:w2c_altbraids_0x5Finitialize(h->mods[1]);return JS_UNDEFINED;
case 6:w2c_altbraids_init(h->mods[1]);return JS_UNDEFINED;
case 7:return JS_NewFloat64(c,w2c_altbraids_buffer(h->mods[1]));
case 8:return JS_NewFloat64(c,w2c_altbraids_params(h->mods[1]));
case 9:w2c_altbraids_render(h->mods[1],words[0],words[1],words[2],words[3],words[4]);return JS_UNDEFINED;
case 10:w2c_altbribe_0x5Finitialize(h->mods[2]);return JS_UNDEFINED;
case 11:w2c_altbribe_init(h->mods[2]);return JS_UNDEFINED;
case 12:return JS_NewFloat64(c,w2c_altbribe_buffer(h->mods[2]));
case 13:return JS_NewFloat64(c,w2c_altbribe_params(h->mods[2]));
case 14:w2c_altbribe_render(h->mods[2],words[0],words[1],words[2],words[3],words[4]);return JS_UNDEFINED;
case 15:w2c_altclouds_0x5Finitialize(h->mods[3]);return JS_UNDEFINED;
case 16:w2c_altclouds_init(h->mods[3]);return JS_UNDEFINED;
case 17:return JS_NewFloat64(c,w2c_altclouds_buffer(h->mods[3]));
case 18:return JS_NewFloat64(c,w2c_altclouds_params(h->mods[3]));
case 19:w2c_altclouds_render(h->mods[3],words[0],words[1],words[2],words[3],words[4]);return JS_UNDEFINED;
case 20:w2c_altdub_0x5Finitialize(h->mods[4]);return JS_UNDEFINED;
case 21:w2c_altdub_init(h->mods[4]);return JS_UNDEFINED;
case 22:return JS_NewFloat64(c,w2c_altdub_buffer(h->mods[4]));
case 23:return JS_NewFloat64(c,w2c_altdub_params(h->mods[4]));
case 24:w2c_altdub_render(h->mods[4],words[0],words[1],words[2],words[3],words[4]);return JS_UNDEFINED;
case 25:w2c_altframes_0x5Finitialize(h->mods[5]);return JS_UNDEFINED;
case 26:w2c_altframes_init(h->mods[5]);return JS_UNDEFINED;
case 27:return JS_NewFloat64(c,w2c_altframes_buffer(h->mods[5]));
case 28:return JS_NewFloat64(c,w2c_altframes_params(h->mods[5]));
case 29:w2c_altframes_render(h->mods[5],words[0],words[1],words[2],words[3],words[4]);return JS_UNDEFINED;
case 30:w2c_altgrids_0x5Finitialize(h->mods[6]);return JS_UNDEFINED;
case 31:w2c_altgrids_init(h->mods[6]);return JS_UNDEFINED;
case 32:return JS_NewFloat64(c,w2c_altgrids_buffer(h->mods[6]));
case 33:return JS_NewFloat64(c,w2c_altgrids_params(h->mods[6]));
case 34:w2c_altgrids_render(h->mods[6],words[0],words[1],words[2],words[3],words[4]);return JS_UNDEFINED;
case 35:w2c_altlenticular_0x5Finitialize(h->mods[7]);return JS_UNDEFINED;
case 36:w2c_altlenticular_init(h->mods[7]);return JS_UNDEFINED;
case 37:return JS_NewFloat64(c,w2c_altlenticular_buffer(h->mods[7]));
case 38:return JS_NewFloat64(c,w2c_altlenticular_params(h->mods[7]));
case 39:w2c_altlenticular_render(h->mods[7],words[0],words[1],words[2],words[3],words[4]);return JS_UNDEFINED;
case 40:w2c_altmarbles_0x5Finitialize(h->mods[8]);return JS_UNDEFINED;
case 41:w2c_altmarbles_init(h->mods[8]);return JS_UNDEFINED;
case 42:return JS_NewFloat64(c,w2c_altmarbles_buffer(h->mods[8]));
case 43:return JS_NewFloat64(c,w2c_altmarbles_params(h->mods[8]));
case 44:w2c_altmarbles_render(h->mods[8],words[0],words[1],words[2],words[3],words[4]);return JS_UNDEFINED;
case 45:w2c_altovercast_0x5Finitialize(h->mods[9]);return JS_UNDEFINED;
case 46:w2c_altovercast_init(h->mods[9]);return JS_UNDEFINED;
case 47:return JS_NewFloat64(c,w2c_altovercast_buffer(h->mods[9]));
case 48:return JS_NewFloat64(c,w2c_altovercast_params(h->mods[9]));
case 49:return JS_NewFloat64(c,w2c_altovercast_staging(h->mods[9]));
case 50:return JS_NewFloat64(c,w2c_altovercast_commitBank(h->mods[9],words[0]));
case 51:w2c_altovercast_render(h->mods[9],words[0],words[1],words[2],words[3],words[4]);return JS_UNDEFINED;
case 52:w2c_altpadbangers_0x5Finitialize(h->mods[10]);return JS_UNDEFINED;
case 53:w2c_altpadbangers_init(h->mods[10]);return JS_UNDEFINED;
case 54:return JS_NewFloat64(c,w2c_altpadbangers_buffer(h->mods[10]));
case 55:return JS_NewFloat64(c,w2c_altpadbangers_params(h->mods[10]));
case 56:w2c_altpadbangers_render(h->mods[10],words[0],words[1],words[2],words[3],words[4]);return JS_UNDEFINED;
case 57:w2c_altpalette_0x5Finitialize(h->mods[11]);return JS_UNDEFINED;
case 58:w2c_altpalette_init(h->mods[11]);return JS_UNDEFINED;
case 59:return JS_NewFloat64(c,w2c_altpalette_buffer(h->mods[11]));
case 60:return JS_NewFloat64(c,w2c_altpalette_params(h->mods[11]));
case 61:w2c_altpalette_render(h->mods[11],words[0],words[1],words[2],words[3],words[4]);return JS_UNDEFINED;
case 62:w2c_altpeaks_0x5Finitialize(h->mods[12]);return JS_UNDEFINED;
case 63:w2c_altpeaks_init(h->mods[12]);return JS_UNDEFINED;
case 64:return JS_NewFloat64(c,w2c_altpeaks_buffer(h->mods[12]));
case 65:return JS_NewFloat64(c,w2c_altpeaks_params(h->mods[12]));
case 66:w2c_altpeaks_render(h->mods[12],words[0],words[1],words[2],words[3],words[4]);return JS_UNDEFINED;
case 67:w2c_altplaits_0x5Finitialize(h->mods[13]);return JS_UNDEFINED;
case 68:w2c_altplaits_init(h->mods[13]);return JS_UNDEFINED;
case 69:return JS_NewFloat64(c,w2c_altplaits_buffer(h->mods[13]));
case 70:return JS_NewFloat64(c,w2c_altplaits_params(h->mods[13]));
case 71:w2c_altplaits_render(h->mods[13],words[0],words[1],words[2],words[3],words[4]);return JS_UNDEFINED;
case 72:w2c_altpoly_0x5Finitialize(h->mods[14]);return JS_UNDEFINED;
case 73:w2c_altpoly_init(h->mods[14]);return JS_UNDEFINED;
case 74:return JS_NewFloat64(c,w2c_altpoly_buffer(h->mods[14]));
case 75:return JS_NewFloat64(c,w2c_altpoly_params(h->mods[14]));
case 76:w2c_altpoly_render(h->mods[14],words[0],words[1],words[2],words[3],words[4]);return JS_UNDEFINED;
case 77:w2c_altrenaissance_0x5Finitialize(h->mods[15]);return JS_UNDEFINED;
case 78:w2c_altrenaissance_init(h->mods[15]);return JS_UNDEFINED;
case 79:return JS_NewFloat64(c,w2c_altrenaissance_buffer(h->mods[15]));
case 80:return JS_NewFloat64(c,w2c_altrenaissance_params(h->mods[15]));
case 81:w2c_altrenaissance_render(h->mods[15],words[0],words[1],words[2],words[3],words[4]);return JS_UNDEFINED;
case 82:w2c_altrestrung_0x5Finitialize(h->mods[16]);return JS_UNDEFINED;
case 83:w2c_altrestrung_init(h->mods[16]);return JS_UNDEFINED;
case 84:return JS_NewFloat64(c,w2c_altrestrung_buffer(h->mods[16]));
case 85:return JS_NewFloat64(c,w2c_altrestrung_params(h->mods[16]));
case 86:w2c_altrestrung_render(h->mods[16],words[0],words[1],words[2],words[3],words[4]);return JS_UNDEFINED;
case 87:w2c_altrings_0x5Finitialize(h->mods[17]);return JS_UNDEFINED;
case 88:w2c_altrings_init(h->mods[17]);return JS_UNDEFINED;
case 89:return JS_NewFloat64(c,w2c_altrings_buffer(h->mods[17]));
case 90:return JS_NewFloat64(c,w2c_altrings_params(h->mods[17]));
case 91:w2c_altrings_render(h->mods[17],words[0],words[1],words[2],words[3],words[4]);return JS_UNDEFINED;
case 92:w2c_altsegments_0x5Finitialize(h->mods[18]);return JS_UNDEFINED;
case 93:w2c_altsegments_init(h->mods[18]);return JS_UNDEFINED;
case 94:return JS_NewFloat64(c,w2c_altsegments_buffer(h->mods[18]));
case 95:return JS_NewFloat64(c,w2c_altsegments_params(h->mods[18]));
case 96:w2c_altsegments_render(h->mods[18],words[0],words[1],words[2],words[3],words[4]);return JS_UNDEFINED;
case 97:w2c_altsheep_0x5Finitialize(h->mods[19]);return JS_UNDEFINED;
case 98:w2c_altsheep_init(h->mods[19]);return JS_UNDEFINED;
case 99:return JS_NewFloat64(c,w2c_altsheep_buffer(h->mods[19]));
case 100:return JS_NewFloat64(c,w2c_altsheep_params(h->mods[19]));
case 101:w2c_altsheep_render(h->mods[19],words[0],words[1],words[2],words[3],words[4]);return JS_UNDEFINED;
case 102:w2c_altstages_0x5Finitialize(h->mods[20]);return JS_UNDEFINED;
case 103:w2c_altstages_init(h->mods[20]);return JS_UNDEFINED;
case 104:return JS_NewFloat64(c,w2c_altstages_buffer(h->mods[20]));
case 105:return JS_NewFloat64(c,w2c_altstages_params(h->mods[20]));
case 106:w2c_altstages_render(h->mods[20],words[0],words[1],words[2],words[3],words[4]);return JS_UNDEFINED;
case 107:w2c_altsupercell_0x5Finitialize(h->mods[21]);return JS_UNDEFINED;
case 108:w2c_altsupercell_init(h->mods[21]);return JS_UNDEFINED;
case 109:return JS_NewFloat64(c,w2c_altsupercell_buffer(h->mods[21]));
case 110:return JS_NewFloat64(c,w2c_altsupercell_params(h->mods[21]));
case 111:w2c_altsupercell_render(h->mods[21],words[0],words[1],words[2],words[3],words[4]);return JS_UNDEFINED;
case 112:w2c_altsuperstage_0x5Finitialize(h->mods[22]);return JS_UNDEFINED;
case 113:w2c_altsuperstage_init(h->mods[22]);return JS_UNDEFINED;
case 114:return JS_NewFloat64(c,w2c_altsuperstage_buffer(h->mods[22]));
case 115:return JS_NewFloat64(c,w2c_altsuperstage_params(h->mods[22]));
case 116:w2c_altsuperstage_render(h->mods[22],words[0],words[1],words[2],words[3],words[4]);return JS_UNDEFINED;
case 117:w2c_alttides_0x5Finitialize(h->mods[23]);return JS_UNDEFINED;
case 118:w2c_alttides_init(h->mods[23]);return JS_UNDEFINED;
case 119:return JS_NewFloat64(c,w2c_alttides_buffer(h->mods[23]));
case 120:return JS_NewFloat64(c,w2c_alttides_params(h->mods[23]));
case 121:w2c_alttides_render(h->mods[23],words[0],words[1],words[2],words[3],words[4]);return JS_UNDEFINED;
case 122:w2c_alttides2_0x5Finitialize(h->mods[24]);return JS_UNDEFINED;
case 123:w2c_alttides2_init(h->mods[24]);return JS_UNDEFINED;
case 124:return JS_NewFloat64(c,w2c_alttides2_buffer(h->mods[24]));
case 125:return JS_NewFloat64(c,w2c_alttides2_params(h->mods[24]));
case 126:w2c_alttides2_render(h->mods[24],words[0],words[1],words[2],words[3],words[4]);return JS_UNDEFINED;
case 127:w2c_alttwigs_0x5Finitialize(h->mods[25]);return JS_UNDEFINED;
case 128:w2c_alttwigs_init(h->mods[25]);return JS_UNDEFINED;
case 129:return JS_NewFloat64(c,w2c_alttwigs_buffer(h->mods[25]));
case 130:return JS_NewFloat64(c,w2c_alttwigs_params(h->mods[25]));
case 131:w2c_alttwigs_render(h->mods[25],words[0],words[1],words[2],words[3],words[4]);return JS_UNDEFINED;
case 132:w2c_altwarps_0x5Finitialize(h->mods[26]);return JS_UNDEFINED;
case 133:w2c_altwarps_init(h->mods[26]);return JS_UNDEFINED;
case 134:return JS_NewFloat64(c,w2c_altwarps_buffer(h->mods[26]));
case 135:return JS_NewFloat64(c,w2c_altwarps_params(h->mods[26]));
case 136:w2c_altwarps_render(h->mods[26],words[0],words[1],words[2],words[3],words[4]);return JS_UNDEFINED;
case 137:w2c_altyarns_0x5Finitialize(h->mods[27]);return JS_UNDEFINED;
case 138:w2c_altyarns_init(h->mods[27]);return JS_UNDEFINED;
case 139:return JS_NewFloat64(c,w2c_altyarns_buffer(h->mods[27]));
case 140:return JS_NewFloat64(c,w2c_altyarns_params(h->mods[27]));
case 141:w2c_altyarns_render(h->mods[27],words[0],words[1],words[2],words[3],words[4]);return JS_UNDEFINED;
case 142:w2c_beads_0x5Finitialize(h->mods[28]);return JS_UNDEFINED;
case 143:return JS_NewFloat64(c,w2c_beads_init(h->mods[28]));
case 144:return JS_NewFloat64(c,w2c_beads_controls(h->mods[28]));
case 145:w2c_beads_beadsFocus(h->mods[28],words[0]);return JS_UNDEFINED;
case 146:w2c_beads_beadsGainRestart(h->mods[28]);return JS_UNDEFINED;
case 147:return JS_NewFloat64(c,w2c_beads_beadsGainTime(h->mods[28]));
case 148:return JS_NewFloat64(c,w2c_beads_beadsImage(h->mods[28]));
case 149:return JS_NewFloat64(c,w2c_beads_beadsHeld(h->mods[28]));
case 150:return JS_NewFloat64(c,w2c_beads_beadsSave(h->mods[28]));
case 151:return JS_NewFloat64(c,w2c_beads_beadsLoad(h->mods[28]));
case 152:return JS_NewFloat64(c,w2c_beads_beadsPorts(h->mods[28]));
case 153:return JS_NewFloat64(c,w2c_beads_beadsJacks(h->mods[28]));
case 154:return JS_NewFloat64(c,w2c_beads_beadsFrames(h->mods[28]));
case 155:return JS_NewFloat64(c,w2c_beads_beadsMeta(h->mods[28]));
case 156:return JS_NewFloat64(c,w2c_beads_beadsTaps(h->mods[28]));
case 157:return JS_NewFloat64(c,w2c_beads_beadsTrace(h->mods[28]));
case 158:w2c_beads_beadsPatch(h->mods[28],words[0]);return JS_UNDEFINED;
case 159:return JS_NewFloat64(c,w2c_beads_run(h->mods[28],(f32)a[0],(f32)a[1],(f32)a[2],(f32)a[3],(f32)a[4],words[5],words[6],words[7]));
case 160:w2c_braids_0x5Finitialize(h->mods[29]);return JS_UNDEFINED;
case 161:return JS_NewFloat64(c,w2c_braids_init(h->mods[29]));
case 162:return JS_NewFloat64(c,w2c_braids_controls(h->mods[29]));
case 163:w2c_braids_braidsCal(h->mods[29],words[0],words[1],words[2]);return JS_UNDEFINED;
case 164:return JS_NewFloat64(c,w2c_braids_braidsPanel(h->mods[29]));
case 165:return JS_NewFloat64(c,w2c_braids_braidsInputs(h->mods[29]));
case 166:return JS_NewFloat64(c,w2c_braids_braidsState(h->mods[29]));
case 167:return JS_NewFloat64(c,w2c_braids_braidsJacks(h->mods[29]));
case 168:return JS_NewFloat64(c,w2c_braids_braidsTicks(h->mods[29]));
case 169:return JS_NewFloat64(c,w2c_braids_run(h->mods[29],(f32)a[0],(f32)a[1],(f32)a[2],(f32)a[3],(f32)a[4],words[5],words[6],words[7]));
case 170:w2c_branches_0x5Finitialize(h->mods[30]);return JS_UNDEFINED;
case 171:return JS_NewFloat64(c,w2c_branches_init(h->mods[30]));
case 172:return JS_NewFloat64(c,w2c_branches_controls(h->mods[30]));
case 173:return JS_NewFloat64(c,w2c_branches_branchesTrace(h->mods[30]));
case 174:w2c_branches_branchesPatch(h->mods[30],words[0]);return JS_UNDEFINED;
case 175:return JS_NewFloat64(c,w2c_branches_run(h->mods[30],(f32)a[0],(f32)a[1],(f32)a[2],(f32)a[3],(f32)a[4],words[5],words[6],words[7]));
case 176:w2c_core_0x5Finitialize(h->mods[31]);return JS_UNDEFINED;
case 177:w2c_core_init(h->mods[31],words[0]);return JS_UNDEFINED;
case 178:return JS_NewFloat64(c,w2c_core_buffer(h->mods[31]));
case 179:return JS_NewFloat64(c,w2c_core_controls(h->mods[31]));
case 180:return JS_NewFloat64(c,w2c_core_jacks(h->mods[31]));
case 181:return JS_NewFloat64(c,w2c_core_gateOut(h->mods[31]));
case 182:return JS_NewFloat64(c,w2c_core_noteInput(h->mods[31]));
case 183:return JS_NewFloat64(c,w2c_core_setScale(h->mods[31],words[0],words[1]));
case 184:w2c_core_clockRecording(h->mods[31],words[0]);return JS_UNDEFINED;
case 185:w2c_core_clockReset(h->mods[31],words[0]);return JS_UNDEFINED;
case 186:return JS_NewFloat64(c,w2c_core_clockScan(h->mods[31]));
case 187:return JS_NewFloat64(c,w2c_core_clockPart(h->mods[31],words[0],(f32)a[1],words[2],(f32)a[3],(f32)a[4],(f32)a[5],words[6]));
case 188:return JS_NewFloat64(c,w2c_core_clockblock(h->mods[31],(f32)a[0],words[1],(f32)a[2],(f32)a[3],(f32)a[4],words[5]));
case 189:return JS_NewFloat64(c,w2c_core_render(h->mods[31],(f32)a[0],(f32)a[1],(f32)a[2],(f32)a[3],(f32)a[4],words[5],words[6]));
case 190:return JS_NewFloat64(c,w2c_core_slope(h->mods[31],(f32)a[0],(f32)a[1],(f32)a[2]));
case 191:w2c_edges_0x5Finitialize(h->mods[32]);return JS_UNDEFINED;
case 192:return JS_NewFloat64(c,w2c_edges_init(h->mods[32]));
case 193:w2c_edges_edgesDin(h->mods[32],words[0],words[1],words[2]);return JS_UNDEFINED;
case 194:return JS_NewFloat64(c,w2c_edges_edgesMidi(h->mods[32],words[0],words[1],words[2],words[3]));
case 195:return JS_NewFloat64(c,w2c_edges_edgesMidiTrace(h->mods[32]));
case 196:w2c_edges_edgesCommand(h->mods[32],words[0]);return JS_UNDEFINED;
case 197:return JS_NewFloat64(c,w2c_edges_edgesMeters(h->mods[32]));
case 198:return JS_NewFloat64(c,w2c_edges_edgesADC(h->mods[32]));
case 199:return JS_NewFloat64(c,w2c_edges_edgesCoefficients(h->mods[32]));
case 200:return JS_NewFloat64(c,w2c_edges_edgesTrim(h->mods[32],words[0],words[1],words[2],words[3]));
case 201:return JS_NewFloat64(c,w2c_edges_edgesExtended(h->mods[32]));
case 202:return JS_NewFloat64(c,w2c_edges_edgesPitch(h->mods[32]));
case 203:return JS_NewFloat64(c,w2c_edges_edgesTake(h->mods[32]));
case 204:return JS_NewFloat64(c,w2c_edges_edgesRecord(h->mods[32],words[0],words[1],words[2]));
case 205:w2c_edges_gatePatch(h->mods[32],words[0],words[1]);return JS_UNDEFINED;
case 206:return JS_NewFloat64(c,w2c_edges_controls(h->mods[32]));
case 207:return JS_NewFloat64(c,w2c_edges_timerState(h->mods[32],words[0],words[1]));
case 208:return JS_NewFloat64(c,w2c_edges_edgesPins(h->mods[32]));
case 209:return JS_NewFloat64(c,w2c_edges_edgesTrace(h->mods[32]));
case 210:w2c_edges_edgesPatch(h->mods[32],words[0]);return JS_UNDEFINED;
case 211:w2c_edges_edgesClock(h->mods[32],words[0]);return JS_UNDEFINED;
case 212:return JS_NewFloat64(c,w2c_edges_edgesDacWords(h->mods[32]));
case 213:return JS_NewFloat64(c,w2c_edges_edgesDacCount(h->mods[32]));
case 214:return JS_NewFloat64(c,w2c_edges_run(h->mods[32],(f32)a[0],(f32)a[1],(f32)a[2],(f32)a[3],(f32)a[4],words[5],words[6],words[7]));
case 215:w2c_elements_0x5Finitialize(h->mods[33]);return JS_UNDEFINED;
case 216:return JS_NewFloat64(c,w2c_elements_init(h->mods[33]));
case 217:return JS_NewFloat64(c,w2c_elements_controls(h->mods[33]));
case 218:return JS_NewFloat64(c,w2c_elements_elementsPanel(h->mods[33]));
case 219:return JS_NewFloat64(c,w2c_elements_elementsTrim(h->mods[33]));
case 220:return JS_NewFloat64(c,w2c_elements_elementsDetail(h->mods[33]));
case 221:return JS_NewFloat64(c,w2c_elements_elementsPins(h->mods[33]));
case 222:return JS_NewFloat64(c,w2c_elements_elementsState(h->mods[33]));
case 223:return JS_NewFloat64(c,w2c_elements_elementsModes(h->mods[33]));
case 224:return JS_NewFloat64(c,w2c_elements_elementsPath(h->mods[33]));
case 225:return JS_NewFloat64(c,w2c_elements_run(h->mods[33],(f32)a[0],(f32)a[1],(f32)a[2],(f32)a[3],(f32)a[4],words[5],words[6],words[7]));
case 226:w2c_frames_0x5Finitialize(h->mods[34]);return JS_UNDEFINED;
case 227:return JS_NewFloat64(c,w2c_frames_init(h->mods[34]));
case 228:return JS_NewFloat64(c,w2c_frames_controls(h->mods[34]));
case 229:return JS_NewFloat64(c,w2c_frames_frameAnimation(h->mods[34],words[0],words[1],words[2],words[3]));
case 230:return JS_NewFloat64(c,w2c_frames_framesPins(h->mods[34]));
case 231:return JS_NewFloat64(c,w2c_frames_framesTrace(h->mods[34]));
case 232:return JS_NewFloat64(c,w2c_frames_keyPtr(h->mods[34]));
case 233:return JS_NewFloat64(c,w2c_frames_framePulse(h->mods[34]));
case 234:return JS_NewFloat64(c,w2c_frames_frameStep(h->mods[34]));
case 235:w2c_frames_keys(h->mods[34],words[0]);return JS_UNDEFINED;
case 236:return JS_NewFloat64(c,w2c_frames_run(h->mods[34],(f32)a[0],(f32)a[1],(f32)a[2],(f32)a[3],(f32)a[4],words[5],words[6],words[7]));
case 237:w2c_grids_0x5Finitialize(h->mods[35]);return JS_UNDEFINED;
case 238:return JS_NewFloat64(c,w2c_grids_init(h->mods[35]));
case 239:return JS_NewFloat64(c,w2c_grids_controls(h->mods[35]));
case 240:w2c_grids_resetStep(h->mods[35]);return JS_UNDEFINED;
case 241:w2c_grids_gridHost(h->mods[35],words[0],words[1],(f32)a[2]);return JS_UNDEFINED;
case 242:w2c_grids_gridButton(h->mods[35],words[0],words[1]);return JS_UNDEFINED;
case 243:return JS_NewFloat64(c,w2c_grids_gridLock(h->mods[35]));
case 244:w2c_grids_gridPatch(h->mods[35],words[0]);return JS_UNDEFINED;
case 245:w2c_grids_gridDin(h->mods[35],words[0]);return JS_UNDEFINED;
case 246:return JS_NewFloat64(c,w2c_grids_gridMidi(h->mods[35],words[0],words[1],words[2],words[3]));
case 247:return JS_NewFloat64(c,w2c_grids_gridSerial(h->mods[35]));
case 248:return JS_NewFloat64(c,w2c_grids_gridPending(h->mods[35]));
case 249:return JS_NewFloat64(c,w2c_grids_gridInputs(h->mods[35]));
case 250:return JS_NewFloat64(c,w2c_grids_gridLedStates(h->mods[35]));
case 251:return JS_NewFloat64(c,w2c_grids_gridResetTrace(h->mods[35]));
case 252:return JS_NewFloat64(c,w2c_grids_gridState(h->mods[35]));
case 253:return JS_NewFloat64(c,w2c_grids_gridMap(h->mods[35]));
case 254:return JS_NewFloat64(c,w2c_grids_run(h->mods[35],(f32)a[0],(f32)a[1],(f32)a[2],(f32)a[3],(f32)a[4],words[5],words[6],words[7]));
case 255:w2c_peaks_0x5Finitialize(h->mods[36]);return JS_UNDEFINED;
case 256:return JS_NewFloat64(c,w2c_peaks_init(h->mods[36]));
case 257:w2c_peaks_peaksConfig(h->mods[36],words[0],words[1],words[2],words[3],words[4],words[5],words[6],words[7],words[8],words[9],words[10],words[11]);return JS_UNDEFINED;
case 258:return JS_NewFloat64(c,w2c_peaks_peaksMode(h->mods[36],words[0]));
case 259:return JS_NewFloat64(c,w2c_peaks_peaksTrace(h->mods[36]));
case 260:w2c_peaks_peaksIO(h->mods[36],words[0],words[1],words[2],words[3]);return JS_UNDEFINED;
case 261:w2c_peaks_peaksZero(h->mods[36],words[0],words[1],words[2],words[3],words[4]);return JS_UNDEFINED;
case 262:return JS_NewFloat64(c,w2c_peaks_run(h->mods[36],(f32)a[0],(f32)a[1],(f32)a[2],(f32)a[3],(f32)a[4],words[5],words[6],words[7]));
case 263:w2c_plaits_0x5Finitialize(h->mods[37]);return JS_UNDEFINED;
case 264:return JS_NewFloat64(c,w2c_plaits_init(h->mods[37]));
case 265:return JS_NewFloat64(c,w2c_plaits_plaitsBuffer(h->mods[37]));
case 266:return JS_NewFloat64(c,w2c_plaits_plaitsBankState(h->mods[37]));
case 267:return JS_NewFloat64(c,w2c_plaits_plaitsInstall(h->mods[37],words[0],words[1]));
case 268:return JS_NewFloat64(c,w2c_plaits_controls(h->mods[37]));
case 269:return JS_NewFloat64(c,w2c_plaits_plaitsInputs(h->mods[37]));
case 270:w2c_plaits_plaitsPatch(h->mods[37],words[0]);return JS_UNDEFINED;
case 271:return JS_NewFloat64(c,w2c_plaits_plaitsReadTravel(h->mods[37]));
case 272:w2c_plaits_plaitsTravel(h->mods[37],words[0],words[1],(f32)a[2],(f32)a[3],(f32)a[4],(f32)a[5],(f32)a[6],(f32)a[7],words[8]);return JS_UNDEFINED;
case 273:return JS_NewFloat64(c,w2c_plaits_plaitsProbe(h->mods[37]));
case 274:return JS_NewFloat64(c,w2c_plaits_plaitsCalibration(h->mods[37]));
case 275:return JS_NewFloat64(c,w2c_plaits_plaitsTrim(h->mods[37],words[0],(f32)a[1],(f32)a[2],(f32)a[3],(f32)a[4],(f32)a[5],(f32)a[6],(f32)a[7],(f32)a[8],(f32)a[9]));
case 276:return JS_NewFloat64(c,w2c_plaits_plaitsState(h->mods[37]));
case 277:return JS_NewFloat64(c,w2c_plaits_run(h->mods[37],(f32)a[0],(f32)a[1],(f32)a[2],(f32)a[3],(f32)a[4],words[5],words[6],words[7]));
case 278:w2c_stages_0x5Finitialize(h->mods[38]);return JS_UNDEFINED;
case 279:return JS_NewFloat64(c,w2c_stages_init(h->mods[38]));
case 280:return JS_NewFloat64(c,w2c_stages_controls(h->mods[38]));
case 281:return JS_NewFloat64(c,w2c_stages_stagePorts(h->mods[38]));
case 282:return JS_NewFloat64(c,w2c_stages_stageJacks(h->mods[38]));
case 283:return JS_NewFloat64(c,w2c_stages_stageActive(h->mods[38]));
case 284:return JS_NewFloat64(c,w2c_stages_stageGates(h->mods[38]));
case 285:return JS_NewFloat64(c,w2c_stages_stageHeads(h->mods[38]));
case 286:return JS_NewFloat64(c,w2c_stages_stageTrace(h->mods[38]));
case 287:return JS_NewFloat64(c,w2c_stages_stageCount(h->mods[38]));
case 288:return JS_NewFloat64(c,w2c_stages_stageBus(h->mods[38]));
case 289:return JS_NewFloat64(c,w2c_stages_stageTx(h->mods[38],words[0]));
case 290:return JS_NewFloat64(c,w2c_stages_stageRx(h->mods[38],words[0]));
case 291:return JS_NewFloat64(c,w2c_stages_stageSent(h->mods[38]));
case 292:return JS_NewFloat64(c,w2c_stages_stageReceive(h->mods[38],words[0]));
case 293:return JS_NewFloat64(c,w2c_stages_stageLinkState(h->mods[38]));
case 294:return JS_NewFloat64(c,w2c_stages_stageChain(h->mods[38],words[0],words[1],words[2]));
case 295:return JS_NewFloat64(c,w2c_stages_stageSlice(h->mods[38],(f32)a[0],words[1],words[2],words[3]));
case 296:return JS_NewFloat64(c,w2c_stages_run(h->mods[38],(f32)a[0],(f32)a[1],(f32)a[2],(f32)a[3],(f32)a[4],words[5],words[6],words[7]));
case 297:return JS_NewFloat64(c,w2c_stages_stageButtons(h->mods[38],words[0]));
case 298:return JS_NewFloat64(c,w2c_stages_stagePoll(h->mods[38],words[0]));
case 299:w2c_streams_0x5Finitialize(h->mods[39]);return JS_UNDEFINED;
case 300:return JS_NewFloat64(c,w2c_streams_init(h->mods[39]));
case 301:return JS_NewFloat64(c,w2c_streams_streamsPins(h->mods[39]));
case 302:return JS_NewFloat64(c,w2c_streams_controls(h->mods[39]));
case 303:return JS_NewFloat64(c,w2c_streams_streamsTrace(h->mods[39]));
case 304:return JS_NewFloat64(c,w2c_streams_streamsLeds(h->mods[39]));
case 305:return JS_NewFloat64(c,w2c_streams_streamsWords(h->mods[39]));
case 306:return JS_NewFloat64(c,w2c_streams_streamsPots(h->mods[39]));
case 307:return JS_NewFloat64(c,w2c_streams_streamsTiming(h->mods[39]));
case 308:return JS_NewFloat64(c,w2c_streams_streamsInitMask(h->mods[39]));
case 309:return JS_NewFloat64(c,w2c_streams_streamsColours(h->mods[39]));
case 310:return JS_NewFloat64(c,w2c_streams_run(h->mods[39],(f32)a[0],(f32)a[1],(f32)a[2],(f32)a[3],(f32)a[4],words[5],words[6],words[7]));
case 311:w2c_tides_0x5Finitialize(h->mods[40]);return JS_UNDEFINED;
case 312:return JS_NewFloat64(c,w2c_tides_init(h->mods[40]));
case 313:return JS_NewFloat64(c,w2c_tides_controls(h->mods[40]));
case 314:return JS_NewFloat64(c,w2c_tides_tidesValue(h->mods[40]));
case 315:return JS_NewFloat64(c,w2c_tides_tidesFiltered(h->mods[40]));
case 316:w2c_tides_tidesTrim(h->mods[40],words[0],words[1],words[2],words[3],words[4]);return JS_UNDEFINED;
case 317:return JS_NewFloat64(c,w2c_tides_tidesPlot(h->mods[40]));
case 318:return JS_NewFloat64(c,w2c_tides_tidesPlotPeriod(h->mods[40]));
case 319:return JS_NewFloat64(c,w2c_tides_tidesPorts(h->mods[40]));
case 320:return JS_NewFloat64(c,w2c_tides_tidesJacks(h->mods[40]));
case 321:return JS_NewFloat64(c,w2c_tides_tidesTrace(h->mods[40]));
case 322:return JS_NewFloat64(c,w2c_tides_run(h->mods[40],(f32)a[0],(f32)a[1],(f32)a[2],(f32)a[3],(f32)a[4],words[5],words[6],words[7]));
case 323:w2c_tides2_0x5Finitialize(h->mods[41]);return JS_UNDEFINED;
case 324:return JS_NewFloat64(c,w2c_tides2_init(h->mods[41]));
case 325:return JS_NewFloat64(c,w2c_tides2_controls(h->mods[41]));
case 326:return JS_NewFloat64(c,w2c_tides2_tidesProbe(h->mods[41]));
case 327:return JS_NewFloat64(c,w2c_tides2_tidesProbeDac(h->mods[41]));
case 328:return JS_NewFloat64(c,w2c_tides2_tidesInput(h->mods[41]));
case 329:return JS_NewFloat64(c,w2c_tides2_tidesTicks(h->mods[41]));
case 330:return JS_NewFloat64(c,w2c_tides2_tidesNative(h->mods[41],words[0],words[1],words[2],words[3],words[4],words[5],(f32)a[6],(f32)a[7],(f32)a[8],(f32)a[9],(f32)a[10]));
case 331:return JS_NewFloat64(c,w2c_tides2_tidesTrim(h->mods[41],words[0],words[1]));
case 332:return JS_NewFloat64(c,w2c_tides2_tidesTrimWord(h->mods[41],words[0]));
case 333:return JS_NewFloat64(c,w2c_tides2_run(h->mods[41],(f32)a[0],(f32)a[1],(f32)a[2],(f32)a[3],(f32)a[4],words[5],words[6],words[7]));
case 334:w2c_warps_0x5Finitialize(h->mods[42]);return JS_UNDEFINED;
case 335:return JS_NewFloat64(c,w2c_warps_init(h->mods[42]));
case 336:return JS_NewFloat64(c,w2c_warps_controls(h->mods[42]));
case 337:return JS_NewFloat64(c,w2c_warps_warpsPorts(h->mods[42]));
case 338:return JS_NewFloat64(c,w2c_warps_warpsJacks(h->mods[42]));
case 339:return JS_NewFloat64(c,w2c_warps_warpsState(h->mods[42]));
case 340:return JS_NewFloat64(c,w2c_warps_warpsBands(h->mods[42]));
case 341:return JS_NewFloat64(c,w2c_warps_warpsProbe(h->mods[42]));
case 342:return JS_NewFloat64(c,w2c_warps_warpsCalibration(h->mods[42]));
case 343:return JS_NewFloat64(c,w2c_warps_warpsContactTrim(h->mods[42]));
case 344:return JS_NewFloat64(c,w2c_warps_warpsPC8(h->mods[42]));
case 345:return JS_NewFloat64(c,w2c_warps_warpsBlocks(h->mods[42]));
case 346:return JS_NewFloat64(c,w2c_warps_run(h->mods[42],(f32)a[0],(f32)a[1],(f32)a[2],(f32)a[3],(f32)a[4],words[5],words[6],words[7]));
case 347:w2c_yarns_0x5Finitialize(h->mods[43]);return JS_UNDEFINED;
case 348:return JS_NewFloat64(c,w2c_yarns_init(h->mods[43]));
case 349:return JS_NewFloat64(c,w2c_yarns_yarnsLeds(h->mods[43]));
case 350:return JS_NewFloat64(c,w2c_yarns_controls(h->mods[43]));
case 351:return JS_NewFloat64(c,w2c_yarns_run(h->mods[43],(f32)a[0],(f32)a[1],(f32)a[2],(f32)a[3],(f32)a[4],words[5],words[6],words[7]));
case 352:w2c_yarns_yarnsMpe(h->mods[43],words[0],words[1],words[2],words[3],words[4],words[5]);return JS_UNDEFINED;
case 353:return JS_NewFloat64(c,w2c_yarns_yarnsInit(h->mods[43],words[0]));
case 354:w2c_yarns_yarnsClockPolicy(h->mods[43],words[0]);return JS_UNDEFINED;
case 355:w2c_yarns_yarnsPanic(h->mods[43]);return JS_UNDEFINED;
case 356:return JS_NewFloat64(c,w2c_yarns_yarnsGet(h->mods[43],words[0],words[1]));
case 357:return JS_NewFloat64(c,w2c_yarns_yarnsSet(h->mods[43],words[0],words[1],words[2]));
case 358:return JS_NewFloat64(c,w2c_yarns_yarnsSequence(h->mods[43]));
case 359:return JS_NewFloat64(c,w2c_yarns_yarnsRecord(h->mods[43],words[0],words[1]));
case 360:return JS_NewFloat64(c,w2c_yarns_yarnsRecorded(h->mods[43],words[0]));
case 361:return JS_NewFloat64(c,w2c_yarns_yarnsCommit(h->mods[43],words[0],words[1]));
case 362:return JS_NewFloat64(c,w2c_yarns_yarnsEvent(h->mods[43],words[0],words[1],words[2],words[3]));
case 363:return JS_NewFloat64(c,w2c_yarns_yarnsRackEvent(h->mods[43],words[0],words[1],words[2],words[3]));
case 364:return JS_NewFloat64(c,w2c_yarns_yarnsState(h->mods[43]));
case 365:return JS_NewFloat64(c,w2c_yarns_yarnsVoiceGates(h->mods[43],words[0]));
case 366:return JS_NewFloat64(c,w2c_yarns_yarnsRecordState(h->mods[43],words[0]));
case 367:return JS_NewFloat64(c,w2c_yarns_yarnsMidiOut(h->mods[43]));
case 368:return JS_NewFloat64(c,w2c_yarns_yarnsMidiSize(h->mods[43]));
case 369:return JS_NewFloat64(c,w2c_yarns_yarnsMidiDropped(h->mods[43]));
case 370:return JS_NewFloat64(c,w2c_yarns_yarnsRun(h->mods[43],words[0]));
case 371:return JS_NewFloat64(c,w2c_yarns_yarnsLearn(h->mods[43],words[0]));
 }return JS_UNDEFINED;
}
static JSValue unit(JSContext*c,JSValueConst self,int argc,JSValueConst*argv){
 Host*h=JS_GetContextOpaque(c);const char*key=JS_ToCString(c,argv[0]);if(!key)return JS_EXCEPTION;
 JSValue o=JS_NewObject(c);
 wasm_rt_trap_t trapped=wasm_rt_impl_try();if(trapped)goto bad;
if(!strcmp(key,"altbeads")&&!h->mods[0]){w2c_altbeads* w=h->mods[0]=calloc(1,sizeof *w); if(!w)goto bad;wasm2c_altbeads_instantiate(w);attach(c,o,w2c_altbeads_memory(w));
JS_SetPropertyStr(c,o,"_initialize",JS_NewCFunctionMagic(c,call,"_initialize",0,JS_CFUNC_generic_magic,0));
JS_SetPropertyStr(c,o,"init",JS_NewCFunctionMagic(c,call,"init",0,JS_CFUNC_generic_magic,1));
JS_SetPropertyStr(c,o,"buffer",JS_NewCFunctionMagic(c,call,"buffer",0,JS_CFUNC_generic_magic,2));
JS_SetPropertyStr(c,o,"params",JS_NewCFunctionMagic(c,call,"params",0,JS_CFUNC_generic_magic,3));
JS_SetPropertyStr(c,o,"render",JS_NewCFunctionMagic(c,call,"render",5,JS_CFUNC_generic_magic,4));
JS_FreeCString(c,key);return o;}
if(!strcmp(key,"altbraids")&&!h->mods[1]){w2c_altbraids* w=h->mods[1]=calloc(1,sizeof *w); if(!w)goto bad;wasm2c_altbraids_instantiate(w);attach(c,o,w2c_altbraids_memory(w));
JS_SetPropertyStr(c,o,"_initialize",JS_NewCFunctionMagic(c,call,"_initialize",0,JS_CFUNC_generic_magic,5));
JS_SetPropertyStr(c,o,"init",JS_NewCFunctionMagic(c,call,"init",0,JS_CFUNC_generic_magic,6));
JS_SetPropertyStr(c,o,"buffer",JS_NewCFunctionMagic(c,call,"buffer",0,JS_CFUNC_generic_magic,7));
JS_SetPropertyStr(c,o,"params",JS_NewCFunctionMagic(c,call,"params",0,JS_CFUNC_generic_magic,8));
JS_SetPropertyStr(c,o,"render",JS_NewCFunctionMagic(c,call,"render",5,JS_CFUNC_generic_magic,9));
JS_FreeCString(c,key);return o;}
if(!strcmp(key,"altbribe")&&!h->mods[2]){w2c_altbribe* w=h->mods[2]=calloc(1,sizeof *w); if(!w)goto bad;wasm2c_altbribe_instantiate(w);attach(c,o,w2c_altbribe_memory(w));
JS_SetPropertyStr(c,o,"_initialize",JS_NewCFunctionMagic(c,call,"_initialize",0,JS_CFUNC_generic_magic,10));
JS_SetPropertyStr(c,o,"init",JS_NewCFunctionMagic(c,call,"init",0,JS_CFUNC_generic_magic,11));
JS_SetPropertyStr(c,o,"buffer",JS_NewCFunctionMagic(c,call,"buffer",0,JS_CFUNC_generic_magic,12));
JS_SetPropertyStr(c,o,"params",JS_NewCFunctionMagic(c,call,"params",0,JS_CFUNC_generic_magic,13));
JS_SetPropertyStr(c,o,"render",JS_NewCFunctionMagic(c,call,"render",5,JS_CFUNC_generic_magic,14));
JS_FreeCString(c,key);return o;}
if(!strcmp(key,"altclouds")&&!h->mods[3]){w2c_altclouds* w=h->mods[3]=calloc(1,sizeof *w); if(!w)goto bad;wasm2c_altclouds_instantiate(w);attach(c,o,w2c_altclouds_memory(w));
JS_SetPropertyStr(c,o,"_initialize",JS_NewCFunctionMagic(c,call,"_initialize",0,JS_CFUNC_generic_magic,15));
JS_SetPropertyStr(c,o,"init",JS_NewCFunctionMagic(c,call,"init",0,JS_CFUNC_generic_magic,16));
JS_SetPropertyStr(c,o,"buffer",JS_NewCFunctionMagic(c,call,"buffer",0,JS_CFUNC_generic_magic,17));
JS_SetPropertyStr(c,o,"params",JS_NewCFunctionMagic(c,call,"params",0,JS_CFUNC_generic_magic,18));
JS_SetPropertyStr(c,o,"render",JS_NewCFunctionMagic(c,call,"render",5,JS_CFUNC_generic_magic,19));
JS_FreeCString(c,key);return o;}
if(!strcmp(key,"altdub")&&!h->mods[4]){w2c_altdub* w=h->mods[4]=calloc(1,sizeof *w); if(!w)goto bad;wasm2c_altdub_instantiate(w);attach(c,o,w2c_altdub_memory(w));
JS_SetPropertyStr(c,o,"_initialize",JS_NewCFunctionMagic(c,call,"_initialize",0,JS_CFUNC_generic_magic,20));
JS_SetPropertyStr(c,o,"init",JS_NewCFunctionMagic(c,call,"init",0,JS_CFUNC_generic_magic,21));
JS_SetPropertyStr(c,o,"buffer",JS_NewCFunctionMagic(c,call,"buffer",0,JS_CFUNC_generic_magic,22));
JS_SetPropertyStr(c,o,"params",JS_NewCFunctionMagic(c,call,"params",0,JS_CFUNC_generic_magic,23));
JS_SetPropertyStr(c,o,"render",JS_NewCFunctionMagic(c,call,"render",5,JS_CFUNC_generic_magic,24));
JS_FreeCString(c,key);return o;}
if(!strcmp(key,"altframes")&&!h->mods[5]){w2c_altframes* w=h->mods[5]=calloc(1,sizeof *w); if(!w)goto bad;wasm2c_altframes_instantiate(w);attach(c,o,w2c_altframes_memory(w));
JS_SetPropertyStr(c,o,"_initialize",JS_NewCFunctionMagic(c,call,"_initialize",0,JS_CFUNC_generic_magic,25));
JS_SetPropertyStr(c,o,"init",JS_NewCFunctionMagic(c,call,"init",0,JS_CFUNC_generic_magic,26));
JS_SetPropertyStr(c,o,"buffer",JS_NewCFunctionMagic(c,call,"buffer",0,JS_CFUNC_generic_magic,27));
JS_SetPropertyStr(c,o,"params",JS_NewCFunctionMagic(c,call,"params",0,JS_CFUNC_generic_magic,28));
JS_SetPropertyStr(c,o,"render",JS_NewCFunctionMagic(c,call,"render",5,JS_CFUNC_generic_magic,29));
JS_FreeCString(c,key);return o;}
if(!strcmp(key,"altgrids")&&!h->mods[6]){w2c_altgrids* w=h->mods[6]=calloc(1,sizeof *w); if(!w)goto bad;wasm2c_altgrids_instantiate(w);attach(c,o,w2c_altgrids_memory(w));
JS_SetPropertyStr(c,o,"_initialize",JS_NewCFunctionMagic(c,call,"_initialize",0,JS_CFUNC_generic_magic,30));
JS_SetPropertyStr(c,o,"init",JS_NewCFunctionMagic(c,call,"init",0,JS_CFUNC_generic_magic,31));
JS_SetPropertyStr(c,o,"buffer",JS_NewCFunctionMagic(c,call,"buffer",0,JS_CFUNC_generic_magic,32));
JS_SetPropertyStr(c,o,"params",JS_NewCFunctionMagic(c,call,"params",0,JS_CFUNC_generic_magic,33));
JS_SetPropertyStr(c,o,"render",JS_NewCFunctionMagic(c,call,"render",5,JS_CFUNC_generic_magic,34));
JS_FreeCString(c,key);return o;}
if(!strcmp(key,"altlenticular")&&!h->mods[7]){w2c_altlenticular* w=h->mods[7]=calloc(1,sizeof *w); if(!w)goto bad;wasm2c_altlenticular_instantiate(w);attach(c,o,w2c_altlenticular_memory(w));
JS_SetPropertyStr(c,o,"_initialize",JS_NewCFunctionMagic(c,call,"_initialize",0,JS_CFUNC_generic_magic,35));
JS_SetPropertyStr(c,o,"init",JS_NewCFunctionMagic(c,call,"init",0,JS_CFUNC_generic_magic,36));
JS_SetPropertyStr(c,o,"buffer",JS_NewCFunctionMagic(c,call,"buffer",0,JS_CFUNC_generic_magic,37));
JS_SetPropertyStr(c,o,"params",JS_NewCFunctionMagic(c,call,"params",0,JS_CFUNC_generic_magic,38));
JS_SetPropertyStr(c,o,"render",JS_NewCFunctionMagic(c,call,"render",5,JS_CFUNC_generic_magic,39));
JS_FreeCString(c,key);return o;}
if(!strcmp(key,"altmarbles")&&!h->mods[8]){w2c_altmarbles* w=h->mods[8]=calloc(1,sizeof *w); if(!w)goto bad;wasm2c_altmarbles_instantiate(w);attach(c,o,w2c_altmarbles_memory(w));
JS_SetPropertyStr(c,o,"_initialize",JS_NewCFunctionMagic(c,call,"_initialize",0,JS_CFUNC_generic_magic,40));
JS_SetPropertyStr(c,o,"init",JS_NewCFunctionMagic(c,call,"init",0,JS_CFUNC_generic_magic,41));
JS_SetPropertyStr(c,o,"buffer",JS_NewCFunctionMagic(c,call,"buffer",0,JS_CFUNC_generic_magic,42));
JS_SetPropertyStr(c,o,"params",JS_NewCFunctionMagic(c,call,"params",0,JS_CFUNC_generic_magic,43));
JS_SetPropertyStr(c,o,"render",JS_NewCFunctionMagic(c,call,"render",5,JS_CFUNC_generic_magic,44));
JS_FreeCString(c,key);return o;}
if(!strcmp(key,"altovercast")&&!h->mods[9]){w2c_altovercast* w=h->mods[9]=calloc(1,sizeof *w); if(!w)goto bad;wasm2c_altovercast_instantiate(w);attach(c,o,w2c_altovercast_memory(w));
JS_SetPropertyStr(c,o,"_initialize",JS_NewCFunctionMagic(c,call,"_initialize",0,JS_CFUNC_generic_magic,45));
JS_SetPropertyStr(c,o,"init",JS_NewCFunctionMagic(c,call,"init",0,JS_CFUNC_generic_magic,46));
JS_SetPropertyStr(c,o,"buffer",JS_NewCFunctionMagic(c,call,"buffer",0,JS_CFUNC_generic_magic,47));
JS_SetPropertyStr(c,o,"params",JS_NewCFunctionMagic(c,call,"params",0,JS_CFUNC_generic_magic,48));
JS_SetPropertyStr(c,o,"staging",JS_NewCFunctionMagic(c,call,"staging",0,JS_CFUNC_generic_magic,49));
JS_SetPropertyStr(c,o,"commitBank",JS_NewCFunctionMagic(c,call,"commitBank",1,JS_CFUNC_generic_magic,50));
JS_SetPropertyStr(c,o,"render",JS_NewCFunctionMagic(c,call,"render",5,JS_CFUNC_generic_magic,51));
JS_FreeCString(c,key);return o;}
if(!strcmp(key,"altpadbangers")&&!h->mods[10]){w2c_altpadbangers* w=h->mods[10]=calloc(1,sizeof *w); if(!w)goto bad;wasm2c_altpadbangers_instantiate(w);attach(c,o,w2c_altpadbangers_memory(w));
JS_SetPropertyStr(c,o,"_initialize",JS_NewCFunctionMagic(c,call,"_initialize",0,JS_CFUNC_generic_magic,52));
JS_SetPropertyStr(c,o,"init",JS_NewCFunctionMagic(c,call,"init",0,JS_CFUNC_generic_magic,53));
JS_SetPropertyStr(c,o,"buffer",JS_NewCFunctionMagic(c,call,"buffer",0,JS_CFUNC_generic_magic,54));
JS_SetPropertyStr(c,o,"params",JS_NewCFunctionMagic(c,call,"params",0,JS_CFUNC_generic_magic,55));
JS_SetPropertyStr(c,o,"render",JS_NewCFunctionMagic(c,call,"render",5,JS_CFUNC_generic_magic,56));
JS_FreeCString(c,key);return o;}
if(!strcmp(key,"altpalette")&&!h->mods[11]){w2c_altpalette* w=h->mods[11]=calloc(1,sizeof *w); if(!w)goto bad;wasm2c_altpalette_instantiate(w);attach(c,o,w2c_altpalette_memory(w));
JS_SetPropertyStr(c,o,"_initialize",JS_NewCFunctionMagic(c,call,"_initialize",0,JS_CFUNC_generic_magic,57));
JS_SetPropertyStr(c,o,"init",JS_NewCFunctionMagic(c,call,"init",0,JS_CFUNC_generic_magic,58));
JS_SetPropertyStr(c,o,"buffer",JS_NewCFunctionMagic(c,call,"buffer",0,JS_CFUNC_generic_magic,59));
JS_SetPropertyStr(c,o,"params",JS_NewCFunctionMagic(c,call,"params",0,JS_CFUNC_generic_magic,60));
JS_SetPropertyStr(c,o,"render",JS_NewCFunctionMagic(c,call,"render",5,JS_CFUNC_generic_magic,61));
JS_FreeCString(c,key);return o;}
if(!strcmp(key,"altpeaks")&&!h->mods[12]){w2c_altpeaks* w=h->mods[12]=calloc(1,sizeof *w); if(!w)goto bad;wasm2c_altpeaks_instantiate(w);attach(c,o,w2c_altpeaks_memory(w));
JS_SetPropertyStr(c,o,"_initialize",JS_NewCFunctionMagic(c,call,"_initialize",0,JS_CFUNC_generic_magic,62));
JS_SetPropertyStr(c,o,"init",JS_NewCFunctionMagic(c,call,"init",0,JS_CFUNC_generic_magic,63));
JS_SetPropertyStr(c,o,"buffer",JS_NewCFunctionMagic(c,call,"buffer",0,JS_CFUNC_generic_magic,64));
JS_SetPropertyStr(c,o,"params",JS_NewCFunctionMagic(c,call,"params",0,JS_CFUNC_generic_magic,65));
JS_SetPropertyStr(c,o,"render",JS_NewCFunctionMagic(c,call,"render",5,JS_CFUNC_generic_magic,66));
JS_FreeCString(c,key);return o;}
if(!strcmp(key,"altplaits")&&!h->mods[13]){w2c_altplaits* w=h->mods[13]=calloc(1,sizeof *w); if(!w)goto bad;wasm2c_altplaits_instantiate(w);attach(c,o,w2c_altplaits_memory(w));
JS_SetPropertyStr(c,o,"_initialize",JS_NewCFunctionMagic(c,call,"_initialize",0,JS_CFUNC_generic_magic,67));
JS_SetPropertyStr(c,o,"init",JS_NewCFunctionMagic(c,call,"init",0,JS_CFUNC_generic_magic,68));
JS_SetPropertyStr(c,o,"buffer",JS_NewCFunctionMagic(c,call,"buffer",0,JS_CFUNC_generic_magic,69));
JS_SetPropertyStr(c,o,"params",JS_NewCFunctionMagic(c,call,"params",0,JS_CFUNC_generic_magic,70));
JS_SetPropertyStr(c,o,"render",JS_NewCFunctionMagic(c,call,"render",5,JS_CFUNC_generic_magic,71));
JS_FreeCString(c,key);return o;}
if(!strcmp(key,"altpoly")&&!h->mods[14]){w2c_altpoly* w=h->mods[14]=calloc(1,sizeof *w); if(!w)goto bad;wasm2c_altpoly_instantiate(w);attach(c,o,w2c_altpoly_memory(w));
JS_SetPropertyStr(c,o,"_initialize",JS_NewCFunctionMagic(c,call,"_initialize",0,JS_CFUNC_generic_magic,72));
JS_SetPropertyStr(c,o,"init",JS_NewCFunctionMagic(c,call,"init",0,JS_CFUNC_generic_magic,73));
JS_SetPropertyStr(c,o,"buffer",JS_NewCFunctionMagic(c,call,"buffer",0,JS_CFUNC_generic_magic,74));
JS_SetPropertyStr(c,o,"params",JS_NewCFunctionMagic(c,call,"params",0,JS_CFUNC_generic_magic,75));
JS_SetPropertyStr(c,o,"render",JS_NewCFunctionMagic(c,call,"render",5,JS_CFUNC_generic_magic,76));
JS_FreeCString(c,key);return o;}
if(!strcmp(key,"altrenaissance")&&!h->mods[15]){w2c_altrenaissance* w=h->mods[15]=calloc(1,sizeof *w); if(!w)goto bad;wasm2c_altrenaissance_instantiate(w);attach(c,o,w2c_altrenaissance_memory(w));
JS_SetPropertyStr(c,o,"_initialize",JS_NewCFunctionMagic(c,call,"_initialize",0,JS_CFUNC_generic_magic,77));
JS_SetPropertyStr(c,o,"init",JS_NewCFunctionMagic(c,call,"init",0,JS_CFUNC_generic_magic,78));
JS_SetPropertyStr(c,o,"buffer",JS_NewCFunctionMagic(c,call,"buffer",0,JS_CFUNC_generic_magic,79));
JS_SetPropertyStr(c,o,"params",JS_NewCFunctionMagic(c,call,"params",0,JS_CFUNC_generic_magic,80));
JS_SetPropertyStr(c,o,"render",JS_NewCFunctionMagic(c,call,"render",5,JS_CFUNC_generic_magic,81));
JS_FreeCString(c,key);return o;}
if(!strcmp(key,"altrestrung")&&!h->mods[16]){w2c_altrestrung* w=h->mods[16]=calloc(1,sizeof *w); if(!w)goto bad;wasm2c_altrestrung_instantiate(w);attach(c,o,w2c_altrestrung_memory(w));
JS_SetPropertyStr(c,o,"_initialize",JS_NewCFunctionMagic(c,call,"_initialize",0,JS_CFUNC_generic_magic,82));
JS_SetPropertyStr(c,o,"init",JS_NewCFunctionMagic(c,call,"init",0,JS_CFUNC_generic_magic,83));
JS_SetPropertyStr(c,o,"buffer",JS_NewCFunctionMagic(c,call,"buffer",0,JS_CFUNC_generic_magic,84));
JS_SetPropertyStr(c,o,"params",JS_NewCFunctionMagic(c,call,"params",0,JS_CFUNC_generic_magic,85));
JS_SetPropertyStr(c,o,"render",JS_NewCFunctionMagic(c,call,"render",5,JS_CFUNC_generic_magic,86));
JS_FreeCString(c,key);return o;}
if(!strcmp(key,"altrings")&&!h->mods[17]){w2c_altrings* w=h->mods[17]=calloc(1,sizeof *w); if(!w)goto bad;wasm2c_altrings_instantiate(w);attach(c,o,w2c_altrings_memory(w));
JS_SetPropertyStr(c,o,"_initialize",JS_NewCFunctionMagic(c,call,"_initialize",0,JS_CFUNC_generic_magic,87));
JS_SetPropertyStr(c,o,"init",JS_NewCFunctionMagic(c,call,"init",0,JS_CFUNC_generic_magic,88));
JS_SetPropertyStr(c,o,"buffer",JS_NewCFunctionMagic(c,call,"buffer",0,JS_CFUNC_generic_magic,89));
JS_SetPropertyStr(c,o,"params",JS_NewCFunctionMagic(c,call,"params",0,JS_CFUNC_generic_magic,90));
JS_SetPropertyStr(c,o,"render",JS_NewCFunctionMagic(c,call,"render",5,JS_CFUNC_generic_magic,91));
JS_FreeCString(c,key);return o;}
if(!strcmp(key,"altsegments")&&!h->mods[18]){w2c_altsegments* w=h->mods[18]=calloc(1,sizeof *w); if(!w)goto bad;wasm2c_altsegments_instantiate(w);attach(c,o,w2c_altsegments_memory(w));
JS_SetPropertyStr(c,o,"_initialize",JS_NewCFunctionMagic(c,call,"_initialize",0,JS_CFUNC_generic_magic,92));
JS_SetPropertyStr(c,o,"init",JS_NewCFunctionMagic(c,call,"init",0,JS_CFUNC_generic_magic,93));
JS_SetPropertyStr(c,o,"buffer",JS_NewCFunctionMagic(c,call,"buffer",0,JS_CFUNC_generic_magic,94));
JS_SetPropertyStr(c,o,"params",JS_NewCFunctionMagic(c,call,"params",0,JS_CFUNC_generic_magic,95));
JS_SetPropertyStr(c,o,"render",JS_NewCFunctionMagic(c,call,"render",5,JS_CFUNC_generic_magic,96));
JS_FreeCString(c,key);return o;}
if(!strcmp(key,"altsheep")&&!h->mods[19]){w2c_altsheep* w=h->mods[19]=calloc(1,sizeof *w); if(!w)goto bad;wasm2c_altsheep_instantiate(w);attach(c,o,w2c_altsheep_memory(w));
JS_SetPropertyStr(c,o,"_initialize",JS_NewCFunctionMagic(c,call,"_initialize",0,JS_CFUNC_generic_magic,97));
JS_SetPropertyStr(c,o,"init",JS_NewCFunctionMagic(c,call,"init",0,JS_CFUNC_generic_magic,98));
JS_SetPropertyStr(c,o,"buffer",JS_NewCFunctionMagic(c,call,"buffer",0,JS_CFUNC_generic_magic,99));
JS_SetPropertyStr(c,o,"params",JS_NewCFunctionMagic(c,call,"params",0,JS_CFUNC_generic_magic,100));
JS_SetPropertyStr(c,o,"render",JS_NewCFunctionMagic(c,call,"render",5,JS_CFUNC_generic_magic,101));
JS_FreeCString(c,key);return o;}
if(!strcmp(key,"altstages")&&!h->mods[20]){w2c_altstages* w=h->mods[20]=calloc(1,sizeof *w); if(!w)goto bad;wasm2c_altstages_instantiate(w);attach(c,o,w2c_altstages_memory(w));
JS_SetPropertyStr(c,o,"_initialize",JS_NewCFunctionMagic(c,call,"_initialize",0,JS_CFUNC_generic_magic,102));
JS_SetPropertyStr(c,o,"init",JS_NewCFunctionMagic(c,call,"init",0,JS_CFUNC_generic_magic,103));
JS_SetPropertyStr(c,o,"buffer",JS_NewCFunctionMagic(c,call,"buffer",0,JS_CFUNC_generic_magic,104));
JS_SetPropertyStr(c,o,"params",JS_NewCFunctionMagic(c,call,"params",0,JS_CFUNC_generic_magic,105));
JS_SetPropertyStr(c,o,"render",JS_NewCFunctionMagic(c,call,"render",5,JS_CFUNC_generic_magic,106));
JS_FreeCString(c,key);return o;}
if(!strcmp(key,"altsupercell")&&!h->mods[21]){w2c_altsupercell* w=h->mods[21]=calloc(1,sizeof *w); if(!w)goto bad;wasm2c_altsupercell_instantiate(w);attach(c,o,w2c_altsupercell_memory(w));
JS_SetPropertyStr(c,o,"_initialize",JS_NewCFunctionMagic(c,call,"_initialize",0,JS_CFUNC_generic_magic,107));
JS_SetPropertyStr(c,o,"init",JS_NewCFunctionMagic(c,call,"init",0,JS_CFUNC_generic_magic,108));
JS_SetPropertyStr(c,o,"buffer",JS_NewCFunctionMagic(c,call,"buffer",0,JS_CFUNC_generic_magic,109));
JS_SetPropertyStr(c,o,"params",JS_NewCFunctionMagic(c,call,"params",0,JS_CFUNC_generic_magic,110));
JS_SetPropertyStr(c,o,"render",JS_NewCFunctionMagic(c,call,"render",5,JS_CFUNC_generic_magic,111));
JS_FreeCString(c,key);return o;}
if(!strcmp(key,"altsuperstage")&&!h->mods[22]){w2c_altsuperstage* w=h->mods[22]=calloc(1,sizeof *w); if(!w)goto bad;wasm2c_altsuperstage_instantiate(w);attach(c,o,w2c_altsuperstage_memory(w));
JS_SetPropertyStr(c,o,"_initialize",JS_NewCFunctionMagic(c,call,"_initialize",0,JS_CFUNC_generic_magic,112));
JS_SetPropertyStr(c,o,"init",JS_NewCFunctionMagic(c,call,"init",0,JS_CFUNC_generic_magic,113));
JS_SetPropertyStr(c,o,"buffer",JS_NewCFunctionMagic(c,call,"buffer",0,JS_CFUNC_generic_magic,114));
JS_SetPropertyStr(c,o,"params",JS_NewCFunctionMagic(c,call,"params",0,JS_CFUNC_generic_magic,115));
JS_SetPropertyStr(c,o,"render",JS_NewCFunctionMagic(c,call,"render",5,JS_CFUNC_generic_magic,116));
JS_FreeCString(c,key);return o;}
if(!strcmp(key,"alttides")&&!h->mods[23]){w2c_alttides* w=h->mods[23]=calloc(1,sizeof *w); if(!w)goto bad;wasm2c_alttides_instantiate(w);attach(c,o,w2c_alttides_memory(w));
JS_SetPropertyStr(c,o,"_initialize",JS_NewCFunctionMagic(c,call,"_initialize",0,JS_CFUNC_generic_magic,117));
JS_SetPropertyStr(c,o,"init",JS_NewCFunctionMagic(c,call,"init",0,JS_CFUNC_generic_magic,118));
JS_SetPropertyStr(c,o,"buffer",JS_NewCFunctionMagic(c,call,"buffer",0,JS_CFUNC_generic_magic,119));
JS_SetPropertyStr(c,o,"params",JS_NewCFunctionMagic(c,call,"params",0,JS_CFUNC_generic_magic,120));
JS_SetPropertyStr(c,o,"render",JS_NewCFunctionMagic(c,call,"render",5,JS_CFUNC_generic_magic,121));
JS_FreeCString(c,key);return o;}
if(!strcmp(key,"alttides2")&&!h->mods[24]){w2c_alttides2* w=h->mods[24]=calloc(1,sizeof *w); if(!w)goto bad;wasm2c_alttides2_instantiate(w);attach(c,o,w2c_alttides2_memory(w));
JS_SetPropertyStr(c,o,"_initialize",JS_NewCFunctionMagic(c,call,"_initialize",0,JS_CFUNC_generic_magic,122));
JS_SetPropertyStr(c,o,"init",JS_NewCFunctionMagic(c,call,"init",0,JS_CFUNC_generic_magic,123));
JS_SetPropertyStr(c,o,"buffer",JS_NewCFunctionMagic(c,call,"buffer",0,JS_CFUNC_generic_magic,124));
JS_SetPropertyStr(c,o,"params",JS_NewCFunctionMagic(c,call,"params",0,JS_CFUNC_generic_magic,125));
JS_SetPropertyStr(c,o,"render",JS_NewCFunctionMagic(c,call,"render",5,JS_CFUNC_generic_magic,126));
JS_FreeCString(c,key);return o;}
if(!strcmp(key,"alttwigs")&&!h->mods[25]){w2c_alttwigs* w=h->mods[25]=calloc(1,sizeof *w); if(!w)goto bad;wasm2c_alttwigs_instantiate(w);attach(c,o,w2c_alttwigs_memory(w));
JS_SetPropertyStr(c,o,"_initialize",JS_NewCFunctionMagic(c,call,"_initialize",0,JS_CFUNC_generic_magic,127));
JS_SetPropertyStr(c,o,"init",JS_NewCFunctionMagic(c,call,"init",0,JS_CFUNC_generic_magic,128));
JS_SetPropertyStr(c,o,"buffer",JS_NewCFunctionMagic(c,call,"buffer",0,JS_CFUNC_generic_magic,129));
JS_SetPropertyStr(c,o,"params",JS_NewCFunctionMagic(c,call,"params",0,JS_CFUNC_generic_magic,130));
JS_SetPropertyStr(c,o,"render",JS_NewCFunctionMagic(c,call,"render",5,JS_CFUNC_generic_magic,131));
JS_FreeCString(c,key);return o;}
if(!strcmp(key,"altwarps")&&!h->mods[26]){w2c_altwarps* w=h->mods[26]=calloc(1,sizeof *w); if(!w)goto bad;wasm2c_altwarps_instantiate(w);attach(c,o,w2c_altwarps_memory(w));
JS_SetPropertyStr(c,o,"_initialize",JS_NewCFunctionMagic(c,call,"_initialize",0,JS_CFUNC_generic_magic,132));
JS_SetPropertyStr(c,o,"init",JS_NewCFunctionMagic(c,call,"init",0,JS_CFUNC_generic_magic,133));
JS_SetPropertyStr(c,o,"buffer",JS_NewCFunctionMagic(c,call,"buffer",0,JS_CFUNC_generic_magic,134));
JS_SetPropertyStr(c,o,"params",JS_NewCFunctionMagic(c,call,"params",0,JS_CFUNC_generic_magic,135));
JS_SetPropertyStr(c,o,"render",JS_NewCFunctionMagic(c,call,"render",5,JS_CFUNC_generic_magic,136));
JS_FreeCString(c,key);return o;}
if(!strcmp(key,"altyarns")&&!h->mods[27]){w2c_altyarns* w=h->mods[27]=calloc(1,sizeof *w); if(!w)goto bad;wasm2c_altyarns_instantiate(w);attach(c,o,w2c_altyarns_memory(w));
JS_SetPropertyStr(c,o,"_initialize",JS_NewCFunctionMagic(c,call,"_initialize",0,JS_CFUNC_generic_magic,137));
JS_SetPropertyStr(c,o,"init",JS_NewCFunctionMagic(c,call,"init",0,JS_CFUNC_generic_magic,138));
JS_SetPropertyStr(c,o,"buffer",JS_NewCFunctionMagic(c,call,"buffer",0,JS_CFUNC_generic_magic,139));
JS_SetPropertyStr(c,o,"params",JS_NewCFunctionMagic(c,call,"params",0,JS_CFUNC_generic_magic,140));
JS_SetPropertyStr(c,o,"render",JS_NewCFunctionMagic(c,call,"render",5,JS_CFUNC_generic_magic,141));
JS_FreeCString(c,key);return o;}
if(!strcmp(key,"beads")&&!h->mods[28]){w2c_beads* w=h->mods[28]=calloc(1,sizeof *w); if(!w)goto bad;wasm2c_beads_instantiate(w);attach(c,o,w2c_beads_memory(w));
JS_SetPropertyStr(c,o,"_initialize",JS_NewCFunctionMagic(c,call,"_initialize",0,JS_CFUNC_generic_magic,142));
JS_SetPropertyStr(c,o,"init",JS_NewCFunctionMagic(c,call,"init",0,JS_CFUNC_generic_magic,143));
JS_SetPropertyStr(c,o,"controls",JS_NewCFunctionMagic(c,call,"controls",0,JS_CFUNC_generic_magic,144));
JS_SetPropertyStr(c,o,"beadsFocus",JS_NewCFunctionMagic(c,call,"beadsFocus",1,JS_CFUNC_generic_magic,145));
JS_SetPropertyStr(c,o,"beadsGainRestart",JS_NewCFunctionMagic(c,call,"beadsGainRestart",0,JS_CFUNC_generic_magic,146));
JS_SetPropertyStr(c,o,"beadsGainTime",JS_NewCFunctionMagic(c,call,"beadsGainTime",0,JS_CFUNC_generic_magic,147));
JS_SetPropertyStr(c,o,"beadsImage",JS_NewCFunctionMagic(c,call,"beadsImage",0,JS_CFUNC_generic_magic,148));
JS_SetPropertyStr(c,o,"beadsHeld",JS_NewCFunctionMagic(c,call,"beadsHeld",0,JS_CFUNC_generic_magic,149));
JS_SetPropertyStr(c,o,"beadsSave",JS_NewCFunctionMagic(c,call,"beadsSave",0,JS_CFUNC_generic_magic,150));
JS_SetPropertyStr(c,o,"beadsLoad",JS_NewCFunctionMagic(c,call,"beadsLoad",0,JS_CFUNC_generic_magic,151));
JS_SetPropertyStr(c,o,"beadsPorts",JS_NewCFunctionMagic(c,call,"beadsPorts",0,JS_CFUNC_generic_magic,152));
JS_SetPropertyStr(c,o,"beadsJacks",JS_NewCFunctionMagic(c,call,"beadsJacks",0,JS_CFUNC_generic_magic,153));
JS_SetPropertyStr(c,o,"beadsFrames",JS_NewCFunctionMagic(c,call,"beadsFrames",0,JS_CFUNC_generic_magic,154));
JS_SetPropertyStr(c,o,"beadsMeta",JS_NewCFunctionMagic(c,call,"beadsMeta",0,JS_CFUNC_generic_magic,155));
JS_SetPropertyStr(c,o,"beadsTaps",JS_NewCFunctionMagic(c,call,"beadsTaps",0,JS_CFUNC_generic_magic,156));
JS_SetPropertyStr(c,o,"beadsTrace",JS_NewCFunctionMagic(c,call,"beadsTrace",0,JS_CFUNC_generic_magic,157));
JS_SetPropertyStr(c,o,"beadsPatch",JS_NewCFunctionMagic(c,call,"beadsPatch",1,JS_CFUNC_generic_magic,158));
JS_SetPropertyStr(c,o,"run",JS_NewCFunctionMagic(c,call,"run",8,JS_CFUNC_generic_magic,159));
JS_FreeCString(c,key);return o;}
if(!strcmp(key,"braids")&&!h->mods[29]){w2c_braids* w=h->mods[29]=calloc(1,sizeof *w); if(!w)goto bad;wasm2c_braids_instantiate(w);attach(c,o,w2c_braids_memory(w));
JS_SetPropertyStr(c,o,"_initialize",JS_NewCFunctionMagic(c,call,"_initialize",0,JS_CFUNC_generic_magic,160));
JS_SetPropertyStr(c,o,"init",JS_NewCFunctionMagic(c,call,"init",0,JS_CFUNC_generic_magic,161));
JS_SetPropertyStr(c,o,"controls",JS_NewCFunctionMagic(c,call,"controls",0,JS_CFUNC_generic_magic,162));
JS_SetPropertyStr(c,o,"braidsCal",JS_NewCFunctionMagic(c,call,"braidsCal",3,JS_CFUNC_generic_magic,163));
JS_SetPropertyStr(c,o,"braidsPanel",JS_NewCFunctionMagic(c,call,"braidsPanel",0,JS_CFUNC_generic_magic,164));
JS_SetPropertyStr(c,o,"braidsInputs",JS_NewCFunctionMagic(c,call,"braidsInputs",0,JS_CFUNC_generic_magic,165));
JS_SetPropertyStr(c,o,"braidsState",JS_NewCFunctionMagic(c,call,"braidsState",0,JS_CFUNC_generic_magic,166));
JS_SetPropertyStr(c,o,"braidsJacks",JS_NewCFunctionMagic(c,call,"braidsJacks",0,JS_CFUNC_generic_magic,167));
JS_SetPropertyStr(c,o,"braidsTicks",JS_NewCFunctionMagic(c,call,"braidsTicks",0,JS_CFUNC_generic_magic,168));
JS_SetPropertyStr(c,o,"run",JS_NewCFunctionMagic(c,call,"run",8,JS_CFUNC_generic_magic,169));
JS_FreeCString(c,key);return o;}
if(!strcmp(key,"branches")&&!h->mods[30]){w2c_branches* w=h->mods[30]=calloc(1,sizeof *w); if(!w)goto bad;wasm2c_branches_instantiate(w);attach(c,o,w2c_branches_memory(w));
JS_SetPropertyStr(c,o,"_initialize",JS_NewCFunctionMagic(c,call,"_initialize",0,JS_CFUNC_generic_magic,170));
JS_SetPropertyStr(c,o,"init",JS_NewCFunctionMagic(c,call,"init",0,JS_CFUNC_generic_magic,171));
JS_SetPropertyStr(c,o,"controls",JS_NewCFunctionMagic(c,call,"controls",0,JS_CFUNC_generic_magic,172));
JS_SetPropertyStr(c,o,"branchesTrace",JS_NewCFunctionMagic(c,call,"branchesTrace",0,JS_CFUNC_generic_magic,173));
JS_SetPropertyStr(c,o,"branchesPatch",JS_NewCFunctionMagic(c,call,"branchesPatch",1,JS_CFUNC_generic_magic,174));
JS_SetPropertyStr(c,o,"run",JS_NewCFunctionMagic(c,call,"run",8,JS_CFUNC_generic_magic,175));
JS_FreeCString(c,key);return o;}
if(!strcmp(key,"core")&&!h->mods[31]){w2c_core* w=h->mods[31]=calloc(1,sizeof *w); if(!w)goto bad;wasm2c_core_instantiate(w);attach(c,o,w2c_core_memory(w));
JS_SetPropertyStr(c,o,"_initialize",JS_NewCFunctionMagic(c,call,"_initialize",0,JS_CFUNC_generic_magic,176));
JS_SetPropertyStr(c,o,"init",JS_NewCFunctionMagic(c,call,"init",1,JS_CFUNC_generic_magic,177));
JS_SetPropertyStr(c,o,"buffer",JS_NewCFunctionMagic(c,call,"buffer",0,JS_CFUNC_generic_magic,178));
JS_SetPropertyStr(c,o,"controls",JS_NewCFunctionMagic(c,call,"controls",0,JS_CFUNC_generic_magic,179));
JS_SetPropertyStr(c,o,"jacks",JS_NewCFunctionMagic(c,call,"jacks",0,JS_CFUNC_generic_magic,180));
JS_SetPropertyStr(c,o,"gateOut",JS_NewCFunctionMagic(c,call,"gateOut",0,JS_CFUNC_generic_magic,181));
JS_SetPropertyStr(c,o,"noteInput",JS_NewCFunctionMagic(c,call,"noteInput",0,JS_CFUNC_generic_magic,182));
JS_SetPropertyStr(c,o,"setScale",JS_NewCFunctionMagic(c,call,"setScale",2,JS_CFUNC_generic_magic,183));
JS_SetPropertyStr(c,o,"clockRecording",JS_NewCFunctionMagic(c,call,"clockRecording",1,JS_CFUNC_generic_magic,184));
JS_SetPropertyStr(c,o,"clockReset",JS_NewCFunctionMagic(c,call,"clockReset",1,JS_CFUNC_generic_magic,185));
JS_SetPropertyStr(c,o,"clockScan",JS_NewCFunctionMagic(c,call,"clockScan",0,JS_CFUNC_generic_magic,186));
JS_SetPropertyStr(c,o,"clockPart",JS_NewCFunctionMagic(c,call,"clockPart",7,JS_CFUNC_generic_magic,187));
JS_SetPropertyStr(c,o,"clockblock",JS_NewCFunctionMagic(c,call,"clockblock",6,JS_CFUNC_generic_magic,188));
JS_SetPropertyStr(c,o,"render",JS_NewCFunctionMagic(c,call,"render",7,JS_CFUNC_generic_magic,189));
JS_SetPropertyStr(c,o,"slope",JS_NewCFunctionMagic(c,call,"slope",3,JS_CFUNC_generic_magic,190));
JS_FreeCString(c,key);return o;}
if(!strcmp(key,"edges")&&!h->mods[32]){w2c_edges* w=h->mods[32]=calloc(1,sizeof *w); if(!w)goto bad;wasm2c_edges_instantiate(w);attach(c,o,w2c_edges_memory(w));
JS_SetPropertyStr(c,o,"_initialize",JS_NewCFunctionMagic(c,call,"_initialize",0,JS_CFUNC_generic_magic,191));
JS_SetPropertyStr(c,o,"init",JS_NewCFunctionMagic(c,call,"init",0,JS_CFUNC_generic_magic,192));
JS_SetPropertyStr(c,o,"edgesDin",JS_NewCFunctionMagic(c,call,"edgesDin",3,JS_CFUNC_generic_magic,193));
JS_SetPropertyStr(c,o,"edgesMidi",JS_NewCFunctionMagic(c,call,"edgesMidi",4,JS_CFUNC_generic_magic,194));
JS_SetPropertyStr(c,o,"edgesMidiTrace",JS_NewCFunctionMagic(c,call,"edgesMidiTrace",0,JS_CFUNC_generic_magic,195));
JS_SetPropertyStr(c,o,"edgesCommand",JS_NewCFunctionMagic(c,call,"edgesCommand",1,JS_CFUNC_generic_magic,196));
JS_SetPropertyStr(c,o,"edgesMeters",JS_NewCFunctionMagic(c,call,"edgesMeters",0,JS_CFUNC_generic_magic,197));
JS_SetPropertyStr(c,o,"edgesADC",JS_NewCFunctionMagic(c,call,"edgesADC",0,JS_CFUNC_generic_magic,198));
JS_SetPropertyStr(c,o,"edgesCoefficients",JS_NewCFunctionMagic(c,call,"edgesCoefficients",0,JS_CFUNC_generic_magic,199));
JS_SetPropertyStr(c,o,"edgesTrim",JS_NewCFunctionMagic(c,call,"edgesTrim",4,JS_CFUNC_generic_magic,200));
JS_SetPropertyStr(c,o,"edgesExtended",JS_NewCFunctionMagic(c,call,"edgesExtended",0,JS_CFUNC_generic_magic,201));
JS_SetPropertyStr(c,o,"edgesPitch",JS_NewCFunctionMagic(c,call,"edgesPitch",0,JS_CFUNC_generic_magic,202));
JS_SetPropertyStr(c,o,"edgesTake",JS_NewCFunctionMagic(c,call,"edgesTake",0,JS_CFUNC_generic_magic,203));
JS_SetPropertyStr(c,o,"edgesRecord",JS_NewCFunctionMagic(c,call,"edgesRecord",3,JS_CFUNC_generic_magic,204));
JS_SetPropertyStr(c,o,"gatePatch",JS_NewCFunctionMagic(c,call,"gatePatch",2,JS_CFUNC_generic_magic,205));
JS_SetPropertyStr(c,o,"controls",JS_NewCFunctionMagic(c,call,"controls",0,JS_CFUNC_generic_magic,206));
JS_SetPropertyStr(c,o,"timerState",JS_NewCFunctionMagic(c,call,"timerState",2,JS_CFUNC_generic_magic,207));
JS_SetPropertyStr(c,o,"edgesPins",JS_NewCFunctionMagic(c,call,"edgesPins",0,JS_CFUNC_generic_magic,208));
JS_SetPropertyStr(c,o,"edgesTrace",JS_NewCFunctionMagic(c,call,"edgesTrace",0,JS_CFUNC_generic_magic,209));
JS_SetPropertyStr(c,o,"edgesPatch",JS_NewCFunctionMagic(c,call,"edgesPatch",1,JS_CFUNC_generic_magic,210));
JS_SetPropertyStr(c,o,"edgesClock",JS_NewCFunctionMagic(c,call,"edgesClock",1,JS_CFUNC_generic_magic,211));
JS_SetPropertyStr(c,o,"edgesDacWords",JS_NewCFunctionMagic(c,call,"edgesDacWords",0,JS_CFUNC_generic_magic,212));
JS_SetPropertyStr(c,o,"edgesDacCount",JS_NewCFunctionMagic(c,call,"edgesDacCount",0,JS_CFUNC_generic_magic,213));
JS_SetPropertyStr(c,o,"run",JS_NewCFunctionMagic(c,call,"run",8,JS_CFUNC_generic_magic,214));
JS_FreeCString(c,key);return o;}
if(!strcmp(key,"elements")&&!h->mods[33]){w2c_elements* w=h->mods[33]=calloc(1,sizeof *w); if(!w)goto bad;wasm2c_elements_instantiate(w);attach(c,o,w2c_elements_memory(w));
JS_SetPropertyStr(c,o,"_initialize",JS_NewCFunctionMagic(c,call,"_initialize",0,JS_CFUNC_generic_magic,215));
JS_SetPropertyStr(c,o,"init",JS_NewCFunctionMagic(c,call,"init",0,JS_CFUNC_generic_magic,216));
JS_SetPropertyStr(c,o,"controls",JS_NewCFunctionMagic(c,call,"controls",0,JS_CFUNC_generic_magic,217));
JS_SetPropertyStr(c,o,"elementsPanel",JS_NewCFunctionMagic(c,call,"elementsPanel",0,JS_CFUNC_generic_magic,218));
JS_SetPropertyStr(c,o,"elementsTrim",JS_NewCFunctionMagic(c,call,"elementsTrim",0,JS_CFUNC_generic_magic,219));
JS_SetPropertyStr(c,o,"elementsDetail",JS_NewCFunctionMagic(c,call,"elementsDetail",0,JS_CFUNC_generic_magic,220));
JS_SetPropertyStr(c,o,"elementsPins",JS_NewCFunctionMagic(c,call,"elementsPins",0,JS_CFUNC_generic_magic,221));
JS_SetPropertyStr(c,o,"elementsState",JS_NewCFunctionMagic(c,call,"elementsState",0,JS_CFUNC_generic_magic,222));
JS_SetPropertyStr(c,o,"elementsModes",JS_NewCFunctionMagic(c,call,"elementsModes",0,JS_CFUNC_generic_magic,223));
JS_SetPropertyStr(c,o,"elementsPath",JS_NewCFunctionMagic(c,call,"elementsPath",0,JS_CFUNC_generic_magic,224));
JS_SetPropertyStr(c,o,"run",JS_NewCFunctionMagic(c,call,"run",8,JS_CFUNC_generic_magic,225));
JS_FreeCString(c,key);return o;}
if(!strcmp(key,"frames")&&!h->mods[34]){w2c_frames* w=h->mods[34]=calloc(1,sizeof *w); if(!w)goto bad;wasm2c_frames_instantiate(w);attach(c,o,w2c_frames_memory(w));
JS_SetPropertyStr(c,o,"_initialize",JS_NewCFunctionMagic(c,call,"_initialize",0,JS_CFUNC_generic_magic,226));
JS_SetPropertyStr(c,o,"init",JS_NewCFunctionMagic(c,call,"init",0,JS_CFUNC_generic_magic,227));
JS_SetPropertyStr(c,o,"controls",JS_NewCFunctionMagic(c,call,"controls",0,JS_CFUNC_generic_magic,228));
JS_SetPropertyStr(c,o,"frameAnimation",JS_NewCFunctionMagic(c,call,"frameAnimation",4,JS_CFUNC_generic_magic,229));
JS_SetPropertyStr(c,o,"framesPins",JS_NewCFunctionMagic(c,call,"framesPins",0,JS_CFUNC_generic_magic,230));
JS_SetPropertyStr(c,o,"framesTrace",JS_NewCFunctionMagic(c,call,"framesTrace",0,JS_CFUNC_generic_magic,231));
JS_SetPropertyStr(c,o,"keyPtr",JS_NewCFunctionMagic(c,call,"keyPtr",0,JS_CFUNC_generic_magic,232));
JS_SetPropertyStr(c,o,"framePulse",JS_NewCFunctionMagic(c,call,"framePulse",0,JS_CFUNC_generic_magic,233));
JS_SetPropertyStr(c,o,"frameStep",JS_NewCFunctionMagic(c,call,"frameStep",0,JS_CFUNC_generic_magic,234));
JS_SetPropertyStr(c,o,"keys",JS_NewCFunctionMagic(c,call,"keys",1,JS_CFUNC_generic_magic,235));
JS_SetPropertyStr(c,o,"run",JS_NewCFunctionMagic(c,call,"run",8,JS_CFUNC_generic_magic,236));
JS_FreeCString(c,key);return o;}
if(!strcmp(key,"grids")&&!h->mods[35]){w2c_grids* w=h->mods[35]=calloc(1,sizeof *w); if(!w)goto bad;wasm2c_grids_instantiate(w);attach(c,o,w2c_grids_memory(w));
JS_SetPropertyStr(c,o,"_initialize",JS_NewCFunctionMagic(c,call,"_initialize",0,JS_CFUNC_generic_magic,237));
JS_SetPropertyStr(c,o,"init",JS_NewCFunctionMagic(c,call,"init",0,JS_CFUNC_generic_magic,238));
JS_SetPropertyStr(c,o,"controls",JS_NewCFunctionMagic(c,call,"controls",0,JS_CFUNC_generic_magic,239));
JS_SetPropertyStr(c,o,"resetStep",JS_NewCFunctionMagic(c,call,"resetStep",0,JS_CFUNC_generic_magic,240));
JS_SetPropertyStr(c,o,"gridHost",JS_NewCFunctionMagic(c,call,"gridHost",3,JS_CFUNC_generic_magic,241));
JS_SetPropertyStr(c,o,"gridButton",JS_NewCFunctionMagic(c,call,"gridButton",2,JS_CFUNC_generic_magic,242));
JS_SetPropertyStr(c,o,"gridLock",JS_NewCFunctionMagic(c,call,"gridLock",0,JS_CFUNC_generic_magic,243));
JS_SetPropertyStr(c,o,"gridPatch",JS_NewCFunctionMagic(c,call,"gridPatch",1,JS_CFUNC_generic_magic,244));
JS_SetPropertyStr(c,o,"gridDin",JS_NewCFunctionMagic(c,call,"gridDin",1,JS_CFUNC_generic_magic,245));
JS_SetPropertyStr(c,o,"gridMidi",JS_NewCFunctionMagic(c,call,"gridMidi",4,JS_CFUNC_generic_magic,246));
JS_SetPropertyStr(c,o,"gridSerial",JS_NewCFunctionMagic(c,call,"gridSerial",0,JS_CFUNC_generic_magic,247));
JS_SetPropertyStr(c,o,"gridPending",JS_NewCFunctionMagic(c,call,"gridPending",0,JS_CFUNC_generic_magic,248));
JS_SetPropertyStr(c,o,"gridInputs",JS_NewCFunctionMagic(c,call,"gridInputs",0,JS_CFUNC_generic_magic,249));
JS_SetPropertyStr(c,o,"gridLedStates",JS_NewCFunctionMagic(c,call,"gridLedStates",0,JS_CFUNC_generic_magic,250));
JS_SetPropertyStr(c,o,"gridResetTrace",JS_NewCFunctionMagic(c,call,"gridResetTrace",0,JS_CFUNC_generic_magic,251));
JS_SetPropertyStr(c,o,"gridState",JS_NewCFunctionMagic(c,call,"gridState",0,JS_CFUNC_generic_magic,252));
JS_SetPropertyStr(c,o,"gridMap",JS_NewCFunctionMagic(c,call,"gridMap",0,JS_CFUNC_generic_magic,253));
JS_SetPropertyStr(c,o,"run",JS_NewCFunctionMagic(c,call,"run",8,JS_CFUNC_generic_magic,254));
JS_FreeCString(c,key);return o;}
if(!strcmp(key,"peaks")&&!h->mods[36]){w2c_peaks* w=h->mods[36]=calloc(1,sizeof *w); if(!w)goto bad;wasm2c_peaks_instantiate(w);attach(c,o,w2c_peaks_memory(w));
JS_SetPropertyStr(c,o,"_initialize",JS_NewCFunctionMagic(c,call,"_initialize",0,JS_CFUNC_generic_magic,255));
JS_SetPropertyStr(c,o,"init",JS_NewCFunctionMagic(c,call,"init",0,JS_CFUNC_generic_magic,256));
JS_SetPropertyStr(c,o,"peaksConfig",JS_NewCFunctionMagic(c,call,"peaksConfig",12,JS_CFUNC_generic_magic,257));
JS_SetPropertyStr(c,o,"peaksMode",JS_NewCFunctionMagic(c,call,"peaksMode",1,JS_CFUNC_generic_magic,258));
JS_SetPropertyStr(c,o,"peaksTrace",JS_NewCFunctionMagic(c,call,"peaksTrace",0,JS_CFUNC_generic_magic,259));
JS_SetPropertyStr(c,o,"peaksIO",JS_NewCFunctionMagic(c,call,"peaksIO",4,JS_CFUNC_generic_magic,260));
JS_SetPropertyStr(c,o,"peaksZero",JS_NewCFunctionMagic(c,call,"peaksZero",5,JS_CFUNC_generic_magic,261));
JS_SetPropertyStr(c,o,"run",JS_NewCFunctionMagic(c,call,"run",8,JS_CFUNC_generic_magic,262));
JS_FreeCString(c,key);return o;}
if(!strcmp(key,"plaits")&&!h->mods[37]){w2c_plaits* w=h->mods[37]=calloc(1,sizeof *w); if(!w)goto bad;wasm2c_plaits_instantiate(w);attach(c,o,w2c_plaits_memory(w));
JS_SetPropertyStr(c,o,"_initialize",JS_NewCFunctionMagic(c,call,"_initialize",0,JS_CFUNC_generic_magic,263));
JS_SetPropertyStr(c,o,"init",JS_NewCFunctionMagic(c,call,"init",0,JS_CFUNC_generic_magic,264));
JS_SetPropertyStr(c,o,"plaitsBuffer",JS_NewCFunctionMagic(c,call,"plaitsBuffer",0,JS_CFUNC_generic_magic,265));
JS_SetPropertyStr(c,o,"plaitsBankState",JS_NewCFunctionMagic(c,call,"plaitsBankState",0,JS_CFUNC_generic_magic,266));
JS_SetPropertyStr(c,o,"plaitsInstall",JS_NewCFunctionMagic(c,call,"plaitsInstall",2,JS_CFUNC_generic_magic,267));
JS_SetPropertyStr(c,o,"controls",JS_NewCFunctionMagic(c,call,"controls",0,JS_CFUNC_generic_magic,268));
JS_SetPropertyStr(c,o,"plaitsInputs",JS_NewCFunctionMagic(c,call,"plaitsInputs",0,JS_CFUNC_generic_magic,269));
JS_SetPropertyStr(c,o,"plaitsPatch",JS_NewCFunctionMagic(c,call,"plaitsPatch",1,JS_CFUNC_generic_magic,270));
JS_SetPropertyStr(c,o,"plaitsReadTravel",JS_NewCFunctionMagic(c,call,"plaitsReadTravel",0,JS_CFUNC_generic_magic,271));
JS_SetPropertyStr(c,o,"plaitsTravel",JS_NewCFunctionMagic(c,call,"plaitsTravel",9,JS_CFUNC_generic_magic,272));
JS_SetPropertyStr(c,o,"plaitsProbe",JS_NewCFunctionMagic(c,call,"plaitsProbe",0,JS_CFUNC_generic_magic,273));
JS_SetPropertyStr(c,o,"plaitsCalibration",JS_NewCFunctionMagic(c,call,"plaitsCalibration",0,JS_CFUNC_generic_magic,274));
JS_SetPropertyStr(c,o,"plaitsTrim",JS_NewCFunctionMagic(c,call,"plaitsTrim",10,JS_CFUNC_generic_magic,275));
JS_SetPropertyStr(c,o,"plaitsState",JS_NewCFunctionMagic(c,call,"plaitsState",0,JS_CFUNC_generic_magic,276));
JS_SetPropertyStr(c,o,"run",JS_NewCFunctionMagic(c,call,"run",8,JS_CFUNC_generic_magic,277));
JS_FreeCString(c,key);return o;}
if(!strcmp(key,"stages")&&!h->mods[38]){w2c_stages* w=h->mods[38]=calloc(1,sizeof *w); if(!w)goto bad;wasm2c_stages_instantiate(w);attach(c,o,w2c_stages_memory(w));
JS_SetPropertyStr(c,o,"_initialize",JS_NewCFunctionMagic(c,call,"_initialize",0,JS_CFUNC_generic_magic,278));
JS_SetPropertyStr(c,o,"init",JS_NewCFunctionMagic(c,call,"init",0,JS_CFUNC_generic_magic,279));
JS_SetPropertyStr(c,o,"controls",JS_NewCFunctionMagic(c,call,"controls",0,JS_CFUNC_generic_magic,280));
JS_SetPropertyStr(c,o,"stagePorts",JS_NewCFunctionMagic(c,call,"stagePorts",0,JS_CFUNC_generic_magic,281));
JS_SetPropertyStr(c,o,"stageJacks",JS_NewCFunctionMagic(c,call,"stageJacks",0,JS_CFUNC_generic_magic,282));
JS_SetPropertyStr(c,o,"stageActive",JS_NewCFunctionMagic(c,call,"stageActive",0,JS_CFUNC_generic_magic,283));
JS_SetPropertyStr(c,o,"stageGates",JS_NewCFunctionMagic(c,call,"stageGates",0,JS_CFUNC_generic_magic,284));
JS_SetPropertyStr(c,o,"stageHeads",JS_NewCFunctionMagic(c,call,"stageHeads",0,JS_CFUNC_generic_magic,285));
JS_SetPropertyStr(c,o,"stageTrace",JS_NewCFunctionMagic(c,call,"stageTrace",0,JS_CFUNC_generic_magic,286));
JS_SetPropertyStr(c,o,"stageCount",JS_NewCFunctionMagic(c,call,"stageCount",0,JS_CFUNC_generic_magic,287));
JS_SetPropertyStr(c,o,"stageBus",JS_NewCFunctionMagic(c,call,"stageBus",0,JS_CFUNC_generic_magic,288));
JS_SetPropertyStr(c,o,"stageTx",JS_NewCFunctionMagic(c,call,"stageTx",1,JS_CFUNC_generic_magic,289));
JS_SetPropertyStr(c,o,"stageRx",JS_NewCFunctionMagic(c,call,"stageRx",1,JS_CFUNC_generic_magic,290));
JS_SetPropertyStr(c,o,"stageSent",JS_NewCFunctionMagic(c,call,"stageSent",0,JS_CFUNC_generic_magic,291));
JS_SetPropertyStr(c,o,"stageReceive",JS_NewCFunctionMagic(c,call,"stageReceive",1,JS_CFUNC_generic_magic,292));
JS_SetPropertyStr(c,o,"stageLinkState",JS_NewCFunctionMagic(c,call,"stageLinkState",0,JS_CFUNC_generic_magic,293));
JS_SetPropertyStr(c,o,"stageChain",JS_NewCFunctionMagic(c,call,"stageChain",3,JS_CFUNC_generic_magic,294));
JS_SetPropertyStr(c,o,"stageSlice",JS_NewCFunctionMagic(c,call,"stageSlice",4,JS_CFUNC_generic_magic,295));
JS_SetPropertyStr(c,o,"run",JS_NewCFunctionMagic(c,call,"run",8,JS_CFUNC_generic_magic,296));
JS_SetPropertyStr(c,o,"stageButtons",JS_NewCFunctionMagic(c,call,"stageButtons",1,JS_CFUNC_generic_magic,297));
JS_SetPropertyStr(c,o,"stagePoll",JS_NewCFunctionMagic(c,call,"stagePoll",1,JS_CFUNC_generic_magic,298));
JS_FreeCString(c,key);return o;}
if(!strcmp(key,"streams")&&!h->mods[39]){w2c_streams* w=h->mods[39]=calloc(1,sizeof *w); if(!w)goto bad;wasm2c_streams_instantiate(w);attach(c,o,w2c_streams_memory(w));
JS_SetPropertyStr(c,o,"_initialize",JS_NewCFunctionMagic(c,call,"_initialize",0,JS_CFUNC_generic_magic,299));
JS_SetPropertyStr(c,o,"init",JS_NewCFunctionMagic(c,call,"init",0,JS_CFUNC_generic_magic,300));
JS_SetPropertyStr(c,o,"streamsPins",JS_NewCFunctionMagic(c,call,"streamsPins",0,JS_CFUNC_generic_magic,301));
JS_SetPropertyStr(c,o,"controls",JS_NewCFunctionMagic(c,call,"controls",0,JS_CFUNC_generic_magic,302));
JS_SetPropertyStr(c,o,"streamsTrace",JS_NewCFunctionMagic(c,call,"streamsTrace",0,JS_CFUNC_generic_magic,303));
JS_SetPropertyStr(c,o,"streamsLeds",JS_NewCFunctionMagic(c,call,"streamsLeds",0,JS_CFUNC_generic_magic,304));
JS_SetPropertyStr(c,o,"streamsWords",JS_NewCFunctionMagic(c,call,"streamsWords",0,JS_CFUNC_generic_magic,305));
JS_SetPropertyStr(c,o,"streamsPots",JS_NewCFunctionMagic(c,call,"streamsPots",0,JS_CFUNC_generic_magic,306));
JS_SetPropertyStr(c,o,"streamsTiming",JS_NewCFunctionMagic(c,call,"streamsTiming",0,JS_CFUNC_generic_magic,307));
JS_SetPropertyStr(c,o,"streamsInitMask",JS_NewCFunctionMagic(c,call,"streamsInitMask",0,JS_CFUNC_generic_magic,308));
JS_SetPropertyStr(c,o,"streamsColours",JS_NewCFunctionMagic(c,call,"streamsColours",0,JS_CFUNC_generic_magic,309));
JS_SetPropertyStr(c,o,"run",JS_NewCFunctionMagic(c,call,"run",8,JS_CFUNC_generic_magic,310));
JS_FreeCString(c,key);return o;}
if(!strcmp(key,"tides")&&!h->mods[40]){w2c_tides* w=h->mods[40]=calloc(1,sizeof *w); if(!w)goto bad;wasm2c_tides_instantiate(w);attach(c,o,w2c_tides_memory(w));
JS_SetPropertyStr(c,o,"_initialize",JS_NewCFunctionMagic(c,call,"_initialize",0,JS_CFUNC_generic_magic,311));
JS_SetPropertyStr(c,o,"init",JS_NewCFunctionMagic(c,call,"init",0,JS_CFUNC_generic_magic,312));
JS_SetPropertyStr(c,o,"controls",JS_NewCFunctionMagic(c,call,"controls",0,JS_CFUNC_generic_magic,313));
JS_SetPropertyStr(c,o,"tidesValue",JS_NewCFunctionMagic(c,call,"tidesValue",0,JS_CFUNC_generic_magic,314));
JS_SetPropertyStr(c,o,"tidesFiltered",JS_NewCFunctionMagic(c,call,"tidesFiltered",0,JS_CFUNC_generic_magic,315));
JS_SetPropertyStr(c,o,"tidesTrim",JS_NewCFunctionMagic(c,call,"tidesTrim",5,JS_CFUNC_generic_magic,316));
JS_SetPropertyStr(c,o,"tidesPlot",JS_NewCFunctionMagic(c,call,"tidesPlot",0,JS_CFUNC_generic_magic,317));
JS_SetPropertyStr(c,o,"tidesPlotPeriod",JS_NewCFunctionMagic(c,call,"tidesPlotPeriod",0,JS_CFUNC_generic_magic,318));
JS_SetPropertyStr(c,o,"tidesPorts",JS_NewCFunctionMagic(c,call,"tidesPorts",0,JS_CFUNC_generic_magic,319));
JS_SetPropertyStr(c,o,"tidesJacks",JS_NewCFunctionMagic(c,call,"tidesJacks",0,JS_CFUNC_generic_magic,320));
JS_SetPropertyStr(c,o,"tidesTrace",JS_NewCFunctionMagic(c,call,"tidesTrace",0,JS_CFUNC_generic_magic,321));
JS_SetPropertyStr(c,o,"run",JS_NewCFunctionMagic(c,call,"run",8,JS_CFUNC_generic_magic,322));
JS_FreeCString(c,key);return o;}
if(!strcmp(key,"tides2")&&!h->mods[41]){w2c_tides2* w=h->mods[41]=calloc(1,sizeof *w); if(!w)goto bad;wasm2c_tides2_instantiate(w);attach(c,o,w2c_tides2_memory(w));
JS_SetPropertyStr(c,o,"_initialize",JS_NewCFunctionMagic(c,call,"_initialize",0,JS_CFUNC_generic_magic,323));
JS_SetPropertyStr(c,o,"init",JS_NewCFunctionMagic(c,call,"init",0,JS_CFUNC_generic_magic,324));
JS_SetPropertyStr(c,o,"controls",JS_NewCFunctionMagic(c,call,"controls",0,JS_CFUNC_generic_magic,325));
JS_SetPropertyStr(c,o,"tidesProbe",JS_NewCFunctionMagic(c,call,"tidesProbe",0,JS_CFUNC_generic_magic,326));
JS_SetPropertyStr(c,o,"tidesProbeDac",JS_NewCFunctionMagic(c,call,"tidesProbeDac",0,JS_CFUNC_generic_magic,327));
JS_SetPropertyStr(c,o,"tidesInput",JS_NewCFunctionMagic(c,call,"tidesInput",0,JS_CFUNC_generic_magic,328));
JS_SetPropertyStr(c,o,"tidesTicks",JS_NewCFunctionMagic(c,call,"tidesTicks",0,JS_CFUNC_generic_magic,329));
JS_SetPropertyStr(c,o,"tidesNative",JS_NewCFunctionMagic(c,call,"tidesNative",11,JS_CFUNC_generic_magic,330));
JS_SetPropertyStr(c,o,"tidesTrim",JS_NewCFunctionMagic(c,call,"tidesTrim",2,JS_CFUNC_generic_magic,331));
JS_SetPropertyStr(c,o,"tidesTrimWord",JS_NewCFunctionMagic(c,call,"tidesTrimWord",1,JS_CFUNC_generic_magic,332));
JS_SetPropertyStr(c,o,"run",JS_NewCFunctionMagic(c,call,"run",8,JS_CFUNC_generic_magic,333));
JS_FreeCString(c,key);return o;}
if(!strcmp(key,"warps")&&!h->mods[42]){w2c_warps* w=h->mods[42]=calloc(1,sizeof *w); if(!w)goto bad;wasm2c_warps_instantiate(w);attach(c,o,w2c_warps_memory(w));
JS_SetPropertyStr(c,o,"_initialize",JS_NewCFunctionMagic(c,call,"_initialize",0,JS_CFUNC_generic_magic,334));
JS_SetPropertyStr(c,o,"init",JS_NewCFunctionMagic(c,call,"init",0,JS_CFUNC_generic_magic,335));
JS_SetPropertyStr(c,o,"controls",JS_NewCFunctionMagic(c,call,"controls",0,JS_CFUNC_generic_magic,336));
JS_SetPropertyStr(c,o,"warpsPorts",JS_NewCFunctionMagic(c,call,"warpsPorts",0,JS_CFUNC_generic_magic,337));
JS_SetPropertyStr(c,o,"warpsJacks",JS_NewCFunctionMagic(c,call,"warpsJacks",0,JS_CFUNC_generic_magic,338));
JS_SetPropertyStr(c,o,"warpsState",JS_NewCFunctionMagic(c,call,"warpsState",0,JS_CFUNC_generic_magic,339));
JS_SetPropertyStr(c,o,"warpsBands",JS_NewCFunctionMagic(c,call,"warpsBands",0,JS_CFUNC_generic_magic,340));
JS_SetPropertyStr(c,o,"warpsProbe",JS_NewCFunctionMagic(c,call,"warpsProbe",0,JS_CFUNC_generic_magic,341));
JS_SetPropertyStr(c,o,"warpsCalibration",JS_NewCFunctionMagic(c,call,"warpsCalibration",0,JS_CFUNC_generic_magic,342));
JS_SetPropertyStr(c,o,"warpsContactTrim",JS_NewCFunctionMagic(c,call,"warpsContactTrim",0,JS_CFUNC_generic_magic,343));
JS_SetPropertyStr(c,o,"warpsPC8",JS_NewCFunctionMagic(c,call,"warpsPC8",0,JS_CFUNC_generic_magic,344));
JS_SetPropertyStr(c,o,"warpsBlocks",JS_NewCFunctionMagic(c,call,"warpsBlocks",0,JS_CFUNC_generic_magic,345));
JS_SetPropertyStr(c,o,"run",JS_NewCFunctionMagic(c,call,"run",8,JS_CFUNC_generic_magic,346));
JS_FreeCString(c,key);return o;}
if(!strcmp(key,"yarns")&&!h->mods[43]){w2c_yarns* w=h->mods[43]=calloc(1,sizeof *w); if(!w)goto bad;wasm2c_yarns_instantiate(w);attach(c,o,w2c_yarns_memory(w));
JS_SetPropertyStr(c,o,"_initialize",JS_NewCFunctionMagic(c,call,"_initialize",0,JS_CFUNC_generic_magic,347));
JS_SetPropertyStr(c,o,"init",JS_NewCFunctionMagic(c,call,"init",0,JS_CFUNC_generic_magic,348));
JS_SetPropertyStr(c,o,"yarnsLeds",JS_NewCFunctionMagic(c,call,"yarnsLeds",0,JS_CFUNC_generic_magic,349));
JS_SetPropertyStr(c,o,"controls",JS_NewCFunctionMagic(c,call,"controls",0,JS_CFUNC_generic_magic,350));
JS_SetPropertyStr(c,o,"run",JS_NewCFunctionMagic(c,call,"run",8,JS_CFUNC_generic_magic,351));
JS_SetPropertyStr(c,o,"yarnsMpe",JS_NewCFunctionMagic(c,call,"yarnsMpe",6,JS_CFUNC_generic_magic,352));
JS_SetPropertyStr(c,o,"yarnsInit",JS_NewCFunctionMagic(c,call,"yarnsInit",1,JS_CFUNC_generic_magic,353));
JS_SetPropertyStr(c,o,"yarnsClockPolicy",JS_NewCFunctionMagic(c,call,"yarnsClockPolicy",1,JS_CFUNC_generic_magic,354));
JS_SetPropertyStr(c,o,"yarnsPanic",JS_NewCFunctionMagic(c,call,"yarnsPanic",0,JS_CFUNC_generic_magic,355));
JS_SetPropertyStr(c,o,"yarnsGet",JS_NewCFunctionMagic(c,call,"yarnsGet",2,JS_CFUNC_generic_magic,356));
JS_SetPropertyStr(c,o,"yarnsSet",JS_NewCFunctionMagic(c,call,"yarnsSet",3,JS_CFUNC_generic_magic,357));
JS_SetPropertyStr(c,o,"yarnsSequence",JS_NewCFunctionMagic(c,call,"yarnsSequence",0,JS_CFUNC_generic_magic,358));
JS_SetPropertyStr(c,o,"yarnsRecord",JS_NewCFunctionMagic(c,call,"yarnsRecord",2,JS_CFUNC_generic_magic,359));
JS_SetPropertyStr(c,o,"yarnsRecorded",JS_NewCFunctionMagic(c,call,"yarnsRecorded",1,JS_CFUNC_generic_magic,360));
JS_SetPropertyStr(c,o,"yarnsCommit",JS_NewCFunctionMagic(c,call,"yarnsCommit",2,JS_CFUNC_generic_magic,361));
JS_SetPropertyStr(c,o,"yarnsEvent",JS_NewCFunctionMagic(c,call,"yarnsEvent",4,JS_CFUNC_generic_magic,362));
JS_SetPropertyStr(c,o,"yarnsRackEvent",JS_NewCFunctionMagic(c,call,"yarnsRackEvent",4,JS_CFUNC_generic_magic,363));
JS_SetPropertyStr(c,o,"yarnsState",JS_NewCFunctionMagic(c,call,"yarnsState",0,JS_CFUNC_generic_magic,364));
JS_SetPropertyStr(c,o,"yarnsVoiceGates",JS_NewCFunctionMagic(c,call,"yarnsVoiceGates",1,JS_CFUNC_generic_magic,365));
JS_SetPropertyStr(c,o,"yarnsRecordState",JS_NewCFunctionMagic(c,call,"yarnsRecordState",1,JS_CFUNC_generic_magic,366));
JS_SetPropertyStr(c,o,"yarnsMidiOut",JS_NewCFunctionMagic(c,call,"yarnsMidiOut",0,JS_CFUNC_generic_magic,367));
JS_SetPropertyStr(c,o,"yarnsMidiSize",JS_NewCFunctionMagic(c,call,"yarnsMidiSize",0,JS_CFUNC_generic_magic,368));
JS_SetPropertyStr(c,o,"yarnsMidiDropped",JS_NewCFunctionMagic(c,call,"yarnsMidiDropped",0,JS_CFUNC_generic_magic,369));
JS_SetPropertyStr(c,o,"yarnsRun",JS_NewCFunctionMagic(c,call,"yarnsRun",1,JS_CFUNC_generic_magic,370));
JS_SetPropertyStr(c,o,"yarnsLearn",JS_NewCFunctionMagic(c,call,"yarnsLearn",1,JS_CFUNC_generic_magic,371));
JS_FreeCString(c,key);return o;}
bad: JS_FreeCString(c,key);JS_FreeValue(c,o);return JS_ThrowInternalError(c,"Missing or invalid DSP");
}
static void releaseUnits(Host*h){
if(h->mods[0]){wasm2c_altbeads_free(h->mods[0]);free(h->mods[0]);}
if(h->mods[1]){wasm2c_altbraids_free(h->mods[1]);free(h->mods[1]);}
if(h->mods[2]){wasm2c_altbribe_free(h->mods[2]);free(h->mods[2]);}
if(h->mods[3]){wasm2c_altclouds_free(h->mods[3]);free(h->mods[3]);}
if(h->mods[4]){wasm2c_altdub_free(h->mods[4]);free(h->mods[4]);}
if(h->mods[5]){wasm2c_altframes_free(h->mods[5]);free(h->mods[5]);}
if(h->mods[6]){wasm2c_altgrids_free(h->mods[6]);free(h->mods[6]);}
if(h->mods[7]){wasm2c_altlenticular_free(h->mods[7]);free(h->mods[7]);}
if(h->mods[8]){wasm2c_altmarbles_free(h->mods[8]);free(h->mods[8]);}
if(h->mods[9]){wasm2c_altovercast_free(h->mods[9]);free(h->mods[9]);}
if(h->mods[10]){wasm2c_altpadbangers_free(h->mods[10]);free(h->mods[10]);}
if(h->mods[11]){wasm2c_altpalette_free(h->mods[11]);free(h->mods[11]);}
if(h->mods[12]){wasm2c_altpeaks_free(h->mods[12]);free(h->mods[12]);}
if(h->mods[13]){wasm2c_altplaits_free(h->mods[13]);free(h->mods[13]);}
if(h->mods[14]){wasm2c_altpoly_free(h->mods[14]);free(h->mods[14]);}
if(h->mods[15]){wasm2c_altrenaissance_free(h->mods[15]);free(h->mods[15]);}
if(h->mods[16]){wasm2c_altrestrung_free(h->mods[16]);free(h->mods[16]);}
if(h->mods[17]){wasm2c_altrings_free(h->mods[17]);free(h->mods[17]);}
if(h->mods[18]){wasm2c_altsegments_free(h->mods[18]);free(h->mods[18]);}
if(h->mods[19]){wasm2c_altsheep_free(h->mods[19]);free(h->mods[19]);}
if(h->mods[20]){wasm2c_altstages_free(h->mods[20]);free(h->mods[20]);}
if(h->mods[21]){wasm2c_altsupercell_free(h->mods[21]);free(h->mods[21]);}
if(h->mods[22]){wasm2c_altsuperstage_free(h->mods[22]);free(h->mods[22]);}
if(h->mods[23]){wasm2c_alttides_free(h->mods[23]);free(h->mods[23]);}
if(h->mods[24]){wasm2c_alttides2_free(h->mods[24]);free(h->mods[24]);}
if(h->mods[25]){wasm2c_alttwigs_free(h->mods[25]);free(h->mods[25]);}
if(h->mods[26]){wasm2c_altwarps_free(h->mods[26]);free(h->mods[26]);}
if(h->mods[27]){wasm2c_altyarns_free(h->mods[27]);free(h->mods[27]);}
if(h->mods[28]){wasm2c_beads_free(h->mods[28]);free(h->mods[28]);}
if(h->mods[29]){wasm2c_braids_free(h->mods[29]);free(h->mods[29]);}
if(h->mods[30]){wasm2c_branches_free(h->mods[30]);free(h->mods[30]);}
if(h->mods[31]){wasm2c_core_free(h->mods[31]);free(h->mods[31]);}
if(h->mods[32]){wasm2c_edges_free(h->mods[32]);free(h->mods[32]);}
if(h->mods[33]){wasm2c_elements_free(h->mods[33]);free(h->mods[33]);}
if(h->mods[34]){wasm2c_frames_free(h->mods[34]);free(h->mods[34]);}
if(h->mods[35]){wasm2c_grids_free(h->mods[35]);free(h->mods[35]);}
if(h->mods[36]){wasm2c_peaks_free(h->mods[36]);free(h->mods[36]);}
if(h->mods[37]){wasm2c_plaits_free(h->mods[37]);free(h->mods[37]);}
if(h->mods[38]){wasm2c_stages_free(h->mods[38]);free(h->mods[38]);}
if(h->mods[39]){wasm2c_streams_free(h->mods[39]);free(h->mods[39]);}
if(h->mods[40]){wasm2c_tides_free(h->mods[40]);free(h->mods[40]);}
if(h->mods[41]){wasm2c_tides2_free(h->mods[41]);free(h->mods[41]);}
if(h->mods[42]){wasm2c_warps_free(h->mods[42]);free(h->mods[42]);}
if(h->mods[43]){wasm2c_yarns_free(h->mods[43]);free(h->mods[43]);}
}
