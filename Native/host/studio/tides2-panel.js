// Jack indices follow the front panel, including the separate FM and V/oct.
export const tideJacks=['Slope','FM','V/oct','Smoothness','Shape','Shift','Trigger','Clock']
const monitor='Mix|I|II|III|IV'
export const tides2Spec=[
 [0,'Ramp',0,'Loop|Attack release|Attack decay'],
 [1,'Slope',.5],[3,'Smoothness',.51],[7,'Range',0,'Audio|Control|Slow'],
 [2,'Trigger',0,'Auto|Open|Gate|Left|Right|Strike'],
 [4,'Clock',0,'Open|Tempo|Left|Right|Gate'],
 [6,'Tempo clock',0,'Beat|Half beat|Quarter beat|Two beats|Four beats'],
 [8,'Slope CV',0,null,-1],[9,'FM / fine',0,null,-1],[10,'Smooth CV',0,null,-1],
 [11,'Shape CV',0,null,-1],[12,'Shift CV',0,null,-1],
 [15,'Trim source',0,'Open|Gate|Left|Right|Sine LFO|+5 V'],
 [13,'Monitor L',0,monitor],[14,'Monitor R',0,monitor],
 [5,'Engine',0,'Native rate|Studio 11|Native · Jack probe']
]
