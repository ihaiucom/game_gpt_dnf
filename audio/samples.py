"""Fetch the selected CC0 VSCO 2 Community Edition recordings for the offline score."""
import concurrent.futures, pathlib, urllib.request, urllib.parse, json, re, time
cache = pathlib.Path('node_modules/.orchestra')
commit = '440300901dfe9275fd84e0b7763af1f8443ae62e'
families = {
    'vln': ('Strings/Violin Section/susVib', 'A2 D3 A3 C4 E4 G4 B4 D5', 2),
    'vshort': ('Strings/Violin Section/Spic', 'G2 D3 A3 C4 G4', 2),
    'cello': ('Strings/Cello Section/susvib', 'C1 G1 D2 A2 E3', 2),
    'short': ('Strings/Cello Section/spic', 'C1 G1 D2 A2 E3', 2),
    'bass': ('Strings/Solo Contrabass/SusNV', 'F#0 C1 F#1', 2),
    'horn': ('Brass/F Horn/sus', 'G1 D2 F2 A2 C3 D4', 3),
    'trumpet': ('Brass/Trumpet/sus/', 'A2 D#3 G3 D4', 2),
    'bone': ('Brass/Tenor Trombone/sus', 'F1 D2 F2 C3', 2),
    'flute': ('Woodwinds/Flute/susvib', 'E3 A3 C4 E4 A4', 1),
    'harp': ('Strings/Harp', 'D2 A2 E3 B3 D4 A4 C5', 1),
    'bell': ('Percussion/Glock', 'C5 G4 G5', 1)
}
drums = {
    'bassdrum':'BDrumNewhit_v6_rr1_Sum','skin':'BDrumNewhit_v3_rr2_Sum',
    'anvil':'Anvil_Hit1_v2_Sum','iron':'BrakeDrum1_Hammer_v3_Sum',
    'tom':'Tumba-HitN_v3_rr1_Sum','click':'Claves1_Hit_v2_rr1_Sum',
    'snare':'Snare2-HitSN_v7_rr2_Sum','rattle':'Snare2-rollSN_v3_rr1_Sum',
    'gong':'gongHit_f','crash':'cymbal-crash1_mf_rr1','swell':'susCymb1-cresc-Short_v1',
    'timp':'Timpani/Timpani2_Hit_v4_rr2_Sum','high':'Timpani/Timpani4_Hit_v4_rr2_Sum',
    'wood':'LogDrumLo_MedM_v2_rr1_Sum','shimmer':'Tamb1-Shake_v1_rr1_Sum',
    'scrape':'susCymb1-scrape1_v1','spark':'Triangle3-Hit_v1_rr2_Sum'
}
def get(entry):
    name,path=entry
    outfile=cache/(name+'.wav')
    if outfile.is_file():return
    url='https://raw.githubusercontent.com/sgossner/VSCO-2-CE/'+commit+'/'+urllib.parse.quote(path)
    for i in range(4):
        try:
            with urllib.request.urlopen(url,timeout=30) as res:data=res.read()
            if data[:4]!=b'RIFF':raise ValueError('Not a WAV file')
            outfile.write_bytes(data)
            return
        except Exception as err:
            if i==3:print(name,err,flush=True)
            time.sleep(i+1)
if __name__=='__main__':
    cache.mkdir(parents=True,exist_ok=True)
    listing=cache/'tree.json'
    if not listing.exists():
        urllib.request.urlretrieve('https://api.github.com/repos/sgossner/VSCO-2-CE/git/trees/'+commit+'?recursive=1',listing)
    tree=json.loads(listing.read_bytes())
    assert tree['sha']==commit
    files=[e['path'] for e in tree['tree'] if e['path'].endswith('.wav')]
    entries={}
    for name,(folder,notes,layer) in families.items():
        for note in notes.split():
            opts=[f for f in files if f.startswith(folder) and ('_'+note+'_' in f or f.endswith('_'+note+'.wav'))]
            if not opts:
                print('Missing',name,note)
                continue
            entries[name+'-'+note]=next((f for f in opts if '_v'+str(layer) in f),opts[0])
    for name,path in drums.items():
        f='Percussion/'+path+'.wav'
        if f in files:entries[name]=f
        else:print('Missing',name)
    (cache/'sources.json').write_text(json.dumps(entries,indent=2))
    with concurrent.futures.ThreadPoolExecutor(8) as pool:
        list(pool.map(get,entries.items()))
    print('Samples',len(list(cache.glob('*.wav'))),'of',len(entries))

