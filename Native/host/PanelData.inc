// node panel-data.mjs. UI only.
case 1: {
if(index<=23)return {"Facet",false,false,false,false,{"Harmonics","Timbre","Morph","Decay","Aux width"},{},{},{},{}};
if(index<=39)return {"Plaits Duo",true,false,false,false,{"","","","",""},{},{0.34,0.4,0.72,0.43,0.5,0.646,0},{0.34,0.4,0.72,0.43,0.5,0.646,0},{0,0,0,0,0,0,1}};
if(index<=135)return {"Plaits Palette",true,false,false,false,{"","","","",""},{},{0.45,0.5,0.5,0.5,0.62,0.55,1},{0.45,0.5,0.5,0.5,0.62,0.55,1},{0,0,0,0,0,0,1}};
if(index<=136)return {"Studies",false,true,false,false,{"Harmonics","Timbre","Morph","Decay","Aux width"},{},{0.31,0.42,0.62,0.58,0.53,0.28},{0.31,0.42,0.62,0.58,0.53,0.28},{}};
if(index<=232)return {"Padbangers Plaits",true,false,false,false,{"","","","",""},{},{0.32,0.43,0.45,0.5,0.53,0.4,1,0,3,12,15,4,0,29,0.35,0.5,0,0.61,0.32,0,0},{0.32,0.43,0.45,0.5,0.53,0.4,1,0,3,12,15,4,0,29,0.35,0.5,0,0.61,0.32,0,0},{0,0,0,0,0,0,1,2,7,16,15,7,0,255,0,0,5,0,0,1,1}};
if(index<=240)return {"DUB STAB PLAITS",true,false,false,false,{"","","","",""},{},{0.46,0.35,0.45,0.45,0.27,15,15,4,2,0,9},{0.46,0.35,0.45,0.45,0.27,15,15,4,2,0,9},{0,0,0,0,0,15,15,7,4,1,100}};
break;}
case 2: {
if(index<=47)return {"Alloy",false,false,false,false,{"Timbre","Colour","FM depth","Rate","Mirror"},{},{},{},{}};
if(index<=90)return {"Bees-in-the-Trees",true,false,false,false,{"","","","",""},{},{0.34,0.4},{0.34,0.4},{0,0}};
if(index<=91)return {"Studies",false,true,false,false,{"Timbre","Colour","FM depth","Rate","Mirror"},{},{0.31,0.42,0.62,0.58,0.53,0.28},{0.31,0.42,0.62,0.58,0.53,0.28},{}};
if(index<=148)return {"Braids Renaissance",true,false,false,false,{"","","","",""},{},{0.38,0.41,2},{0.38,0.41,2},{0,0,7}};
break;}
case 3: {
if(index<=3)return {"Matter",false,false,false,false,{"Geometry","Exciter","Brightness","Damping","Alternation"},{},{},{},{}};
if(index<=4)return {"Studies",false,false,false,false,{"","Exciter","","","Alternation"},{},{0.31,0.42,0.62,0.58,0.53,0.28},{0.31,0.42,0.62,0.58,0.53,0.28},{}};
break;}
case 5: {
if(index<=3)return {"Scatter",false,true,true,true,{"Time","Size","Shape","Density","Orbit"},{},{},{},{}};
if(index<=4)return {"Drizzlet",true,false,false,true,{"","","","",""},{},{0.4,0.62,0.3,0.56,0.4,0.5,0.59,0.7},{0.4,0.62,0.3,0.56,0.4,0.5,0.59,0.7},{0,0,0,0,0,0,0,0}};
if(index<=12)return {"Drizzlet",true,true,true,false,{"","","","",""},{"Position","Damping","Strike","-","-","-","-","Amount"},{0.4,0.62,0.3,0.56,0.4,0.5,0.59,0.7},{0.4,0.62,0.3,0.56,0.4,0.5,0.59,0.7},{0,0,0,0,0,0,0,0}};
if(index<=13)return {"Studies",false,true,true,true,{"Time","Size","Shape","Density","Orbit"},{},{0.31,0.42,0.62,0.58,0.53,0.28},{0.31,0.42,0.62,0.58,0.53,0.28},{}};
if(index<=18)return {"Restrung",true,true,false,true,{"","","","",""},{},{0.6,0.65,0.66,0.34,0.56,0.8,0.5,0.5,0.5,0.5,0},{0.6,0.65,0.66,0.34,0.56,0.8,0.5,0.5,0.5,0.5,0},{0,0,0,0,0,0,0,0,0,0,2}};
break;}
case 6: {
if(index<=3)return {"Contact",false,false,false,false,{"Algorithm","Timbre","Drive A","Drive B","Exchange"},{},{},{},{}};
if(index<=4)return {"Contact",false,false,false,false,{"Phase","Timbre","Drive A","Drive B","Exchange"},{},{},{},{}};
if(index<=7)return {"Contact",false,false,false,false,{"Frequency","Timbre","Drive A","Drive B","Exchange"},{},{},{},{}};
if(index<=8)return {"Parasites",true,false,false,false,{"","","","","Exchange"},{"X position","Y position","LFO rate","LFO depth","Room size"},{0.35,0.62,0.65,0.72,0},{0.35,0.62,0.65,0.72,0},{0,0,0,0,3}};
if(index<=10)return {"Parasites",true,false,true,false,{"","","","","Exchange"},{},{0.35,0.62,0.65,0.72,0},{0.35,0.62,0.65,0.72,0},{0,0,0,0,3}};
if(index<=11)return {"Parasites",true,false,false,false,{"","","","","Exchange"},{},{0.35,0.62,0.65,0.72,0},{0.35,0.62,0.65,0.72,0},{0,0,0,0,3}};
if(index<=14)return {"Parasites",true,false,true,false,{"","","","","Exchange"},{},{0.35,0.62,0.65,0.72,0},{0.35,0.62,0.65,0.72,0},{0,0,0,0,3}};
if(index<=15)return {"Parasites",true,false,false,false,{"","","","","Exchange"},{"Rate","Time","Feedback","Dry / wet","Delay type"},{0.35,0.62,0.65,0.72,0},{0.35,0.62,0.65,0.72,0},{0,0,0,0,3}};
if(index<=16)return {"Parasites",true,false,true,false,{"","","","","Exchange"},{},{0.35,0.62,0.65,0.72,0},{0.35,0.62,0.65,0.72,0},{0,0,0,0,3}};
if(index<=22)return {"Studies",false,false,false,false,{"Algorithm","Timbre","Drive A","Drive B","Exchange"},{},{0.31,0.42,0.62,0.58,0.53,0.28},{0.31,0.42,0.62,0.58,0.53,0.28},{}};
if(index<=23)return {"Studies",false,false,true,false,{"Algorithm","Timbre","Drive A","Drive B","Exchange"},{},{0.31,0.42,0.62,0.58,0.53,0.28},{0.31,0.42,0.62,0.58,0.53,0.28},{}};
break;}
case 7: {
if(index<=3)return {"Duet",false,true,false,false,{"Tune A","Colour A","Tune B","Colour B","Offset"},{},{},{},{}};
if(index<=4)return {"Dead Man’s Catch",true,false,false,false,{"","","","",""},{"A  Attack","A  Decay","A  Sustain","A  Release","B  Attack","B  Decay","B  Sustain","B  Release"},{0.76,0.17,0.34,0.72,0.69,0.1,0.3,0.42},{0.76,0.17,0.34,0.72,0.69,0.1,0.3,0.42},{0,0,0,0,0,0,0,0}};
if(index<=5)return {"Dead Man’s Catch",true,false,false,false,{"","","","",""},{"A  Rate","A  Shape","A  Parameter","A  Phase","B  Rate","B  Shape","B  Parameter","B  Phase"},{0.76,0.17,0.34,0.72,0.69,0.1,0.3,0.42},{0.76,0.17,0.34,0.72,0.69,0.1,0.3,0.42},{0,0,0,0,0,0,0,0}};
if(index<=6)return {"Dead Man’s Catch",true,false,false,false,{"","","","",""},{"A  Level","A  Shape","A  Parameter","A  Phase","B  Level","B  Shape","B  Parameter","B  Phase"},{0.76,0.17,0.34,0.72,0.69,0.1,0.3,0.42},{0.76,0.17,0.34,0.72,0.69,0.1,0.3,0.42},{0,0,0,0,0,0,0,0}};
if(index<=7)return {"Dead Man’s Catch",true,false,false,false,{"","","","",""},{"A  Pitch","A  Punch","A  Tone","A  Decay","B  Pitch","B  Punch","B  Tone","B  Decay"},{0.76,0.17,0.34,0.72,0.69,0.1,0.3,0.42},{0.76,0.17,0.34,0.72,0.69,0.1,0.3,0.42},{0,0,0,0,0,0,0,0}};
if(index<=8)return {"Dead Man’s Catch",true,false,false,false,{"","","","",""},{"A  Pitch","A  Tone","A  Snappy","A  Decay","B  Pitch","B  Tone","B  Snappy","B  Decay"},{0.76,0.17,0.34,0.72,0.69,0.1,0.3,0.42},{0.76,0.17,0.34,0.72,0.69,0.1,0.3,0.42},{0,0,0,0,0,0,0,0}};
if(index<=9)return {"Dead Man’s Catch",true,false,false,false,{"","","","",""},{"A  Pitch","A  Decay","A  Pitch random","A  Decay random","B  Pitch","B  Decay","B  Pitch random","B  Decay random"},{0.76,0.17,0.34,0.72,0.69,0.1,0.3,0.42},{0.76,0.17,0.34,0.72,0.69,0.1,0.3,0.42},{0,0,0,0,0,0,0,0}};
if(index<=10)return {"Dead Man’s Catch",true,false,false,false,{"","","","",""},{"A  Pitch","A  FM depth","A  Decay","A  Noise","B  Pitch","B  FM depth","B  Decay","B  Noise"},{0.76,0.17,0.34,0.72,0.69,0.1,0.3,0.42},{0.76,0.17,0.34,0.72,0.69,0.1,0.3,0.42},{0,0,0,0,0,0,0,0}};
if(index<=11)return {"Dead Man’s Catch",true,false,false,false,{"","","","",""},{"A  Initial delay","A  Duration","A  Delay","A  Repeats","B  Initial delay","B  Duration","B  Delay","B  Repeats"},{0.76,0.17,0.34,0.72,0.69,0.1,0.3,0.42},{0.2,0.5,0.34,0.72,0.25,0.31,0.3,0.42},{0,0,0,0,0,0,0,0}};
if(index<=12)return {"Dead Man’s Catch",true,false,false,false,{"","","","",""},{"A  Acceptance","A  Repeat chance","A  Delay","A  Delay random","B  Acceptance","B  Repeat chance","B  Delay","B  Delay random"},{0.76,0.17,0.34,0.72,0.69,0.1,0.3,0.42},{0.76,0.17,0.34,0.72,0.69,0.1,0.3,0.42},{0,0,0,0,0,0,0,0}};
if(index<=13)return {"Dead Man’s Catch",true,false,false,false,{"","","","",""},{"A  Step 1","A  Step 2","A  Step 3","A  Step 4","B  Step 1","B  Step 2","B  Step 3","B  Step 4"},{0.76,0.17,0.34,0.72,0.69,0.1,0.3,0.42},{0.76,0.17,0.34,0.72,0.69,0.1,0.3,0.42},{0,0,0,0,0,0,0,0}};
if(index<=14)return {"Dead Man’s Catch",true,false,false,false,{"","","","",""},{"A  Tone","A  Transition","A  Noise","A  Distortion","B  Tone","B  Transition","B  Noise","B  Distortion"},{0.76,0.17,0.34,0.72,0.69,0.1,0.3,0.42},{0.76,0.17,0.34,0.72,0.69,0.1,0.3,0.42},{0,0,0,0,0,0,0,0}};
if(index<=15)return {"Dead Man’s Catch",true,false,false,false,{"","","","",""},{"A  Rate","A  P0","A  P1","A  P2","B  Rate","B  P0","B  P1","B  P2"},{0.76,0.17,0.34,0.72,0.69,0.1,0.3,0.42},{0.76,0.17,0.34,0.72,0.69,0.1,0.3,0.42},{0,0,0,0,0,0,0,0}};
if(index<=18)return {"Dead Man’s Catch",true,false,false,false,{"","","","",""},{"A  Attack","A  Decay","A  Sustain","A  Release","B  Attack","B  Decay","B  Sustain","B  Release"},{0.76,0.17,0.34,0.72,0.69,0.1,0.3,0.42},{0.76,0.17,0.34,0.72,0.69,0.1,0.3,0.42},{0,0,0,0,0,0,0,0}};
if(index<=19)return {"Dead Man’s Catch",true,false,false,false,{"","","","",""},{"A  Attack","A  Decay","A  Level random","A  Decay random","B  Attack","B  Decay","B  Level random","B  Decay random"},{0.76,0.17,0.34,0.72,0.69,0.1,0.3,0.42},{0.76,0.17,0.34,0.72,0.69,0.1,0.3,0.42},{0,0,0,0,0,0,0,0}};
if(index<=20)return {"Dead Man’s Catch",true,false,false,false,{"","","","",""},{"A  Gravity","A  Loss","A  Amplitude","A  Velocity","B  Gravity","B  Loss","B  Amplitude","B  Velocity"},{0.76,0.17,0.34,0.72,0.69,0.1,0.3,0.42},{0.76,0.17,0.34,0.72,0.69,0.1,0.3,0.42},{0,0,0,0,0,0,0,0}};
if(index<=21)return {"Dead Man’s Catch",true,false,false,false,{"","","","",""},{"A  Tone","A  Decay","A  Pitch random","A  Hit random","B  Tone","B  Decay","B  Pitch random","B  Hit random"},{0.76,0.17,0.34,0.72,0.69,0.1,0.3,0.42},{0.76,0.17,0.34,0.72,0.69,0.1,0.3,0.42},{0,0,0,0,0,0,0,0}};
if(index<=22)return {"Dead Man’s Catch",true,false,false,false,{"","","","",""},{"A  Pitch","A  Snappy","A  Pitch random","A  Hit random","B  Pitch","B  Snappy","B  Pitch random","B  Hit random"},{0.76,0.17,0.34,0.72,0.69,0.1,0.3,0.42},{0.76,0.17,0.34,0.72,0.69,0.1,0.3,0.42},{0,0,0,0,0,0,0,0}};
if(index<=23)return {"Dead Man’s Catch",true,false,false,false,{"","","","",""},{"A  Probability","A  Span","A  Length","A  Divider","B  Probability","B  Span","B  Length","B  Divider"},{0.76,0.17,0.34,0.72,0.69,0.1,0.3,0.42},{0.76,0.17,0.34,0,0.69,0.1,0.3,0},{0,0,0,0,0,0,0,0}};
if(index<=24)return {"Dead Man’s Catch",true,false,false,false,{"","","","",""},{"A  Step 1","A  Step 2","A  Step 3","A  Step 4","B  Step 1","B  Step 2","B  Step 3","B  Step 4"},{0.76,0.17,0.34,0.72,0.69,0.1,0.3,0.42},{0.76,0.17,0.34,0.72,0.69,0.1,0.3,0.42},{0,0,0,0,0,0,0,0}};
if(index<=26)return {"Dead Man’s Catch",true,false,false,false,{"","","","",""},{"A  Rate","A  Shape","A  FM rate","A  FM depth","B  Rate","B  Shape","B  FM rate","B  FM depth"},{0.76,0.17,0.34,0.72,0.69,0.1,0.3,0.42},{0.76,0.17,0.34,0.72,0.69,0.1,0.3,0.42},{0,0,0,0,0,0,0,0}};
if(index<=28)return {"Dead Man’s Catch",true,false,false,false,{"","","","",""},{"A  Rate","A  Shape","A  Shape rate","A  Shape depth","B  Rate","B  Shape","B  Shape rate","B  Shape depth"},{0.76,0.17,0.34,0.72,0.69,0.1,0.3,0.42},{0.76,0.17,0.34,0.72,0.69,0.1,0.3,0.42},{0,0,0,0,0,0,0,0}};
if(index<=29)return {"Dead Man’s Catch",true,false,false,false,{"","","","",""},{"A  Pitch ratio","A  Shape","A  Shape rate","A  Shape depth","B  Pitch ratio","B  Shape","B  Shape rate","B  Shape depth"},{0.76,0.17,0.34,0.72,0.69,0.1,0.3,0.42},{0.76,0.17,0.34,0.72,0.69,0.1,0.3,0.42},{0,0,0,0,0,0,0,0}};
if(index<=31)return {"Studies",false,true,false,false,{"Tune A","Colour A","Tune B","Colour B","Offset"},{},{0.31,0.42,0.62,0.58,0.53,0.28},{0.31,0.42,0.62,0.58,0.53,0.28},{}};
break;}
case 8: {
if(index<=0)return {"Relief",false,false,false,false,{"East","North","Density","Chaos","Travel"},{},{},{},{}};
if(index<=1)return {"Relief",false,false,false,false,{"Length I","Length II","Density","Length III","Travel"},{},{},{},{}};
if(index<=8)return {"Truchets · maps",true,true,false,false,{"","","","",""},{},{0.5,0.5,0.8,0.75,0.75,1},{0.5,0.5,0.8,0.75,0.75,1},{0,0,0,0,0,0}};
if(index<=9)return {"Studies",false,true,false,false,{"","","Density","Chaos","Travel"},{},{0.31,0.42,0.62,0.58,0.53,0.28},{0.31,0.42,0.62,0.58,0.53,0.28},{}};
break;}
case 9: {
if(index<=3)return {"Fork",false,false,false,false,{"Bias I","Bias II","Tone I","Tone II","Coupling"},{},{},{},{}};
if(index<=7)return {"Twigs · timing",true,false,false,false,{"","","","",""},{},{0.31,0.76,0.62},{0.31,0.76,0.62},{0,0,0}};
if(index<=8)return {"Studies",false,true,false,false,{"Bias I","Bias II","Tone I","Tone II","Coupling"},{},{0.31,0.42,0.62,0.58,0.53,0.28},{0.31,0.42,0.62,0.58,0.53,0.28},{}};
break;}
case 10: {
if(index<=5)return {"Pixel",false,false,false,false,{"Level I","Level II","Level III","Level IV","Staircase"},{},{},{},{}};
if(index<=6)return {"Studies",false,true,false,false,{"Level I","Level II","Level III","Level IV","Staircase"},{},{0.31,0.42,0.62,0.58,0.53,0.28},{0.31,0.42,0.62,0.58,0.53,0.28},{}};
break;}
case 11: {
if(index<=4)return {"Fold",false,false,false,false,{"Rise","Fall","Hold","Release","Contour"},{},{},{},{}};
if(index<=14)return {"Fold",false,true,false,false,{"Rise","Fall","Hold","Release","Contour"},{},{},{},{}};
if(index<=15)return {"Fold",false,false,false,false,{"Rise","Fall","Hold","Release","Contour"},{},{},{},{}};
if(index<=16)return {"Qiemem",true,false,false,false,{"","","","",""},{},{0,0.2,0,0.3,0.7,0.4,0.5,0.5,0.5,0.3,0},{0,0.2,0,0.3,0.7,0.4,0.5,0.5,0.5,0.3,0},{0,0,0,0,0,0,0,0,0,0,1}};
if(index<=32)return {"Qiemem · Advanced",true,false,false,false,{"","","","",""},{},{0.35,0.56,0.65,0.48,0.51,0.76,0.61,0.35,0.21,0.37,0.44,0.5,0,0,0},{0.35,0.56,0.65,0.48,0.51,0.76,0.61,0.35,0.21,0.37,0.44,0.5,0,0,0},{0,0,0,0,0,0,0,0,0,0,0,0,1,3,1}};
if(index<=33)return {"Studies",false,true,false,false,{"Rise","Fall","Hold","Release","Contour"},{},{0.31,0.42,0.62,0.58,0.53,0.28},{0.31,0.42,0.62,0.58,0.53,0.28},{}};
if(index<=35)return {"BRIBESTAGES",true,false,false,false,{"","","","",""},{"","","","","","","","","","","","","-"},{0.23,0.37,0.52,0.6,0.76,0.86,0.31,0.25,0.4,0.33,0.29,0.48,0,0,0,1,2,3,0,1},{0.23,0.37,0.52,0.6,0.76,0.86,0.31,0.25,0.4,0.33,0.29,0.48,0,0,0,1,2,3,0,1},{0,0,0,0,0,0,0,0,0,0,0,0,31,1,3,3,3,3,3,3}};
if(index<=36)return {"BRIBESTAGES",true,false,false,false,{"","","","",""},{},{0.23,0.37,0.52,0.6,0.76,0.86,0.31,0.25,0.4,0.33,0.29,0.48,0,0,0,1,2,3,0,1},{0.23,0.37,0.52,0.6,0.76,0.86,0.31,0.25,0.4,0.33,0.29,0.48,0,0,0,1,2,3,0,1},{0,0,0,0,0,0,0,0,0,0,0,0,31,1,3,3,3,3,3,3}};
if(index<=39)return {"Superstage",true,false,false,false,{"","","","",""},{},{0.48,0.68,0.24,0.1,0.35,0.68,0.5,0.58,0.25,0.56,0.7,0.05,2,0,1,0,0,0,0,0,0},{0.48,0.68,0.24,0.1,0.35,0.68,0.5,0.58,0.25,0.56,0.7,0.05,2,0,1,0,0,0,0,0,0},{0,0,0,0,0,0,0,0,0,0,0,0,4,1,4,2,1,1,1,1,1}};
break;}
case 12: {
if(index<=0)return {"Quartet",false,true,false,false,{"Frame","Depth","Rate","","Crossover"},{},{},{},{}};
if(index<=1)return {"Quartet",false,false,false,false,{"Frame","","","","Crossover"},{},{},{},{}};
if(index<=2)return {"Quartet",false,true,false,false,{"","","","","Crossover"},{},{},{},{}};
if(index<=3)return {"Quartet",false,false,false,false,{"LFO rate","Shape","Shape spread","","Crossover"},{},{},{},{}};
if(index<=4)return {"Quartet",false,false,false,false,{"Gain I","Gain II","Gain III","Gain IV","Crossover"},{},{},{},{}};
if(index<=5)return {"Parasites",true,true,false,false,{"","","","",""},{},{0.2,0.5,0.34,0.72,0.25,0,0.3},{0.2,0.5,0.34,0.72,0.25,0,0.3},{0,0,0,0,0,0,0}};
if(index<=6)return {"Parasites · Poly LFO",true,true,false,false,{"","","","",""},{},{0.68,0.45,0.37,0.56,0.31,0},{0.68,0.45,0.37,0.56,0.31,0},{0,0,0,0,0,1}};
if(index<=8)return {"Studies",false,true,true,false,{"Frame","Depth","Rate","","Crossover"},{},{0.31,0.42,0.62,0.58,0.53,0.28},{0.31,0.42,0.62,0.58,0.53,0.28},{}};
break;}
case 13: {
if(index<=3)return {"Press",false,false,false,false,{"Threshold","Amount","Attack","Release","Parallel"},{},{},{},{}};
if(index<=7)return {"Press",false,true,false,false,{"Shape L","Colour L","Shape R","Colour R","Parallel"},{},{},{},{}};
if(index<=9)return {"Press",false,false,false,false,{"Shape L","Colour L","Shape R","Colour R","Parallel"},{},{},{},{}};
if(index<=10)return {"Press",false,false,false,false,{"Cutoff L","CV L","Cutoff R","CV R","Parallel"},{},{},{},{}};
if(index<=11)return {"Press",false,false,false,false,{"Rate L","Balance L","Rate R","Balance R","Parallel"},{},{},{},{}};
if(index<=13)return {"Press",false,false,false,false,{"Threshold L","Amount L","Threshold R","Amount R","Parallel"},{},{},{},{}};
if(index<=17)return {"Press",false,true,false,false,{"Attack","Colour L","Release","Colour R","Parallel"},{},{},{},{}};
if(index<=19)return {"Press",false,false,false,false,{"Attack","Colour L","Release","Colour R","Parallel"},{},{},{},{}};
if(index<=20)return {"Studies",false,false,false,false,{"Threshold","Amount","Attack","Release","Parallel"},{},{0.31,0.42,0.62,0.58,0.53,0.28},{0.31,0.42,0.62,0.58,0.53,0.28},{}};
break;}
case 14: {
if(index<=5)return {"Accord",false,false,false,false,{"Voice II","Voice III","Voice IV","Spread","Intonation"},{},{},{},{}};
if(index<=47)return {"Loom · oscillator",true,false,false,false,{"","","","",""},{},{0.33,0.47},{0.33,0.47},{0,0}};
if(index<=48)return {"Studies",false,true,false,false,{"Voice II","Voice III","Voice IV","Spread","Intonation"},{},{0.31,0.42,0.62,0.58,0.53,0.28},{0.31,0.42,0.62,0.58,0.53,0.28},{}};
break;}
case 15: {
if(index<=2)return {"Crest",false,false,false,false,{"Slope","Shape","Smoothness","Balance","Cycle offset"},{},{},{},{}};
if(index<=5)return {"Parasites",true,false,false,false,{"","","","",""},{},{0.5,0.55,0.54,1,0,0.5},{0.5,0.55,0.54,1,0,0.5},{0,0,0,2,2,0}};
if(index<=6)return {"Sheep · wavetable",true,false,false,false,{"","","","",""},{},{0.5,0.55,0.54,1,0,0.5},{0.5,0.55,0.54,1,0,0.5},{0,0,0,2,2,0}};
if(index<=7)return {"Studies",false,false,false,false,{"Slope","Shape","Smoothness","Balance","Cycle offset"},{},{0.31,0.42,0.62,0.58,0.53,0.28},{0.31,0.42,0.62,0.58,0.53,0.28},{}};
if(index<=8)return {"Studies",false,true,false,false,{"Slope","Shape","Smoothness","Balance","Cycle offset"},{},{0.31,0.42,0.62,0.58,0.53,0.28},{0.31,0.42,0.62,0.58,0.53,0.28},{}};
if(index<=9)return {"Studies",false,false,false,false,{"Slope","Shape","Smoothness","Balance","Cycle offset"},{},{0.31,0.42,0.62,0.58,0.53,0.28},{0.31,0.42,0.62,0.58,0.53,0.28},{}};
if(index<=10)return {"Studies",false,true,false,false,{"Slope","Shape","Smoothness","Balance","Cycle offset"},{},{0.31,0.42,0.62,0.58,0.53,0.28},{0.31,0.42,0.62,0.58,0.53,0.28},{}};
break;}
case 16: {
if(index<=3)return {"Current",false,true,false,false,{"Shape","Shift","Pair","Blend","Rotation"},{},{},{},{}};
if(index<=14)return {"Freshets",true,false,false,false,{"","","","",""},{},{0.43,0.57,0.61,0.54},{0.43,0.57,0.61,0.54},{0,0,0,0}};
if(index<=15)return {"Studies",false,true,false,false,{"Shape","Shift","Pair","Blend","Rotation"},{},{0.31,0.42,0.62,0.58,0.53,0.28},{0.31,0.42,0.62,0.58,0.53,0.28},{}};
break;}
case 18: {
if(index<=3)return {"Map",false,true,false,false,{"Bias","Spread","Déjà Vu","Length","Inversion"},{},{},{},{}};
if(index<=8)return {"Resurrection · loop",true,false,false,false,{"","","","",""},{},{0.4,0,0.14,0},{0.4,0,0.14,0},{0,0,0,3}};
if(index<=15)return {"Truchets · maps",true,true,false,false,{"","","","",""},{},{0.5,0.5,0.8,0.75,0.75,1},{0.5,0.5,0.8,0.75,0.75,1},{0,0,0,0,0,0}};
if(index<=16)return {"Studies",false,true,false,false,{"Bias","Spread","Déjà Vu","Length","Inversion"},{},{0.31,0.42,0.62,0.58,0.53,0.28},{0.31,0.42,0.62,0.58,0.53,0.28},{}};
break;}
case 19: {
if(index<=1)return {"Divide",false,false,false,false,{"Cutoff I","Resonance I","Cutoff II","Resonance II","Cross FM"},{},{},{},{}};
break;}
case 20: {
if(index<=1)return {"Liquid",false,false,false,false,{"Cutoff","Resonance","In I gain","","Pole blend"},{},{},{},{}};
if(index<=2)return {"Liquid",false,false,false,false,{"Cutoff","Resonance","","","Pole blend"},{},{},{},{}};
break;}
case 21: {
if(index<=0)return {"Strata",false,false,false,false,{"Low shelf","Peak I","Peak II","High shelf","Tilt"},{},{},{},{}};
break;}
case 22: {
if(index<=0)return {"Polarity",false,true,false,false,{"Gain I","Gain II","Gain III","Gain IV","Polarity wave"},{},{},{},{}};
break;}
case 23: {
if(index<=1)return {"Balance",false,false,false,false,{"Gain I","Gain II","Gain III","Null target","Null"},{},{},{},{}};
break;}
case 24: {
if(index<=1)return {"Aperture",false,false,false,false,{"Gain I","Gain II","Gain III","Gain IV","Headroom"},{},{},{},{}};
break;}
case 25: {
if(index<=0)return {"Logic",false,true,false,false,{"Sign trim","","","Sample trim","Held fold"},{},{},{},{}};
break;}
case 26: {
if(index<=0)return {"Junction",false,false,false,false,{"","Sum A","Sum B","","Difference"},{},{},{},{}};
break;}
case 27: {
if(index<=0)return {"Impact",false,false,false,false,{"Gain","","","","Transient"},{},{},{},{}};
break;}
case 28: {
if(index<=0)return {"Reference",false,true,false,false,{"Offset","Depth","Rate","Level","Drift"},{},{},{},{}};
break;}
