import asyncio, json, sys, shutil, os, urllib.parse
from playwright.async_api import async_playwright
RAW=sys.argv[1]; OUT=sys.argv[2]; os.makedirs(OUT,exist_ok=True)
for f in os.listdir(RAW): shutil.copy(os.path.join(RAW,f), '/tmp/market/'+f)
for f in ['web-guest.png','card-story.png']: shutil.copy('/tmp/shots/'+f,'/tmp/market/'+f)
PEACH=['#FFF4E0','#FFE3C2','#FFD3A3']; MINT=['#F4FBF6','#DDF3E5','#BFE6CD']; SKY=['#F6FAFE','#E1EEFA','#C8DFF4']; CREAM=['#FFFDF8','#FBF4E4','#F3E6C6']; LILAC=['#F7F8FC','#E6ECF7','#CFDCF0']
def B(c1,c2): return [[-0.2,-0.05,900,c1],[0.55,0.62,1000,c2]]
I=dict(w=1320,h=2868,headTop=170,devW=1120,devTop=700)
P=dict(w=2064,h=2752,uBase=1750,headTop=110,devW=1330,devTop=470,kind='ipad')
iphone=[
 dict(I,img='iphone-3-event.png',bg=PEACH,blobs=B('#FFFFFF','#FFC48A'),title='Party invites,<br>Aussie style.',sub='Mates RSVP in 5 seconds. No app needed.',rot=-2,
      emojis=[['🔥',0.04,0.27,200,-15],['🍻',0.8,0.25,180,12],['🌭',0.06,0.86,170,10]],stickers=[dict(t='Guests need no app ✅',x=0.44,y=0.225,r=5)]),
 dict(I,img='iphone-2-create.png',bg=SKY,blobs=B('#FFFFFF','#A9CFEA'),title='Make an invite<br>in 30 seconds',sub='Pick a vibe: BBQ, footy, Cup Day, Chrissy…',rot=2,
      emojis=[['🏉',0.05,0.27,190,-12],['🎄',0.82,0.24,180,10],['🏖️',0.8,0.88,170,-8]],stickers=[dict(t='8 Aussie themes 🎨',x=0.47,y=0.225,r=-5)]),
 dict(I,img='iphone-4-byo.png',bg=MINT,blobs=B('#FFFFFF','#9ED8B6'),title="Who's bringing<br>what? Sorted.",sub='No more 12 bags of chips and no ice 🧊',rot=-2,
      emojis=[['🧊',0.04,0.28,190,-10],['🥗',0.82,0.26,170,12],['🍖',0.06,0.88,180,8]],stickers=[dict(t='Tap to claim 🙋',x=0.55,y=0.225,r=6)]),
 dict(I,img='iphone-5-sweep.png',bg=LILAC,blobs=B('#FFFFFF','#BFD3F0'),title='Cup sweep<br>in one tap 🐎',sub='Everyone locked in gets a horse',rot=2,
      emojis=[['🏆',0.04,0.27,190,-12],['🎩',0.82,0.25,170,10],['🐎',0.78,0.88,190,-6]],stickers=[dict(t='Money stays offline 😉',x=0.04,y=0.225,r=-6,light=1)]),
 dict(I,img='card-story.png',kind='card',bg=CREAM,blobs=B('#FFFFFF','#F5D98F'),title='Story-ready<br>invite cards 📸',sub='Post to Instagram or drop in the family chat',rot=-3,devW=980,
      emojis=[['✨',0.05,0.28,180,-10],['🎉',0.82,0.26,180,12],['📱',0.06,0.88,170,8]],stickers=[dict(t='Story + feed sizes ✨',x=0.45,y=0.225,r=6)]),
 dict(I,img='iphone-6-wall.png',bg=PEACH,blobs=B('#FFFFFF','#FFC48A'),title='Get the group<br>chat hyped',sub='Hype wall, PayID chip-in & weather',rot=2,
      emojis=[['💬',0.05,0.27,190,-10],['☀️',0.82,0.25,180,10],['💸',0.07,0.88,170,8]],stickers=[dict(t='No logins. Ever. 🙌',x=0.44,y=0.225,r=-5)]),
 dict(I,img='iphone-1-home.png',bg=SKY,blobs=B('#FFFFFF','#A9CFEA'),title='All your parties<br>in one place',sub='BBQs, footy finals, Cup Day & Chrissy drinks',rot=-2,
      emojis=[['🔥',0.05,0.27,190,-10],['🏉',0.82,0.25,180,10],['🎄',0.07,0.88,170,8]],stickers=[dict(t='Free to use 💚',x=0.56,y=0.225,r=6)]),
]
extra=[dict(I,img='web-guest.png',bg=MINT,blobs=B('#FFFFFF','#9ED8B6'),title='Mates RSVP<br>from the link',sub='Any phone. No app. No login. 5 seconds.',rot=-2,emojis=[['🔒',0.04,0.27,190,-12],['📲',0.82,0.25,180,10],['🎉',0.07,0.88,170,8]],stickers=[dict(t='Works on Android too ✅',x=0.40,y=0.225,r=5)])]
ipad=[
 dict(P,img='ipad-3-event.png',bg=PEACH,blobs=B('#FFFFFF','#FFC48A'),title='Your whole party,<br>on one big screen',sub='Guests, BYO list, sweep and chat side by side',rot=-1.5,
      emojis=[['🔥',0.04,0.07,220,-12],['🍻',0.86,0.06,200,10],['🌭',0.05,0.9,200,8]],stickers=[dict(t='iPad ready 💻',x=0.72,y=0.222,r=6)]),
 dict(P,img='ipad-6-wall.png',bg=MINT,blobs=B('#FFFFFF','#9ED8B6'),title='Get the group<br>chat hyped',sub='Hype wall, Cup sweep & PayID chip-in',rot=1.5,
      emojis=[['💬',0.04,0.08,210,-10],['🐎',0.86,0.07,200,10],['💸',0.06,0.9,190,8]],stickers=[dict(t='No logins. Ever. 🙌',x=0.04,y=0.222,r=-6)]),
 dict(P,img='ipad-2-create.png',bg=SKY,blobs=B('#FFFFFF','#A9CFEA'),title='Make an invite<br>in 30 seconds',sub='8 Aussie themes, from BBQs to Cup Day',rot=-1.5,
      emojis=[['🏉',0.04,0.08,210,-12],['🎄',0.86,0.07,200,10],['🏖️',0.85,0.9,190,-8]],stickers=[dict(t='Free 💚',x=0.76,y=0.222,r=6)]),
 dict(P,img='ipad-4-byo.png',bg=LILAC,blobs=B('#FFFFFF','#BFD3F0'),title="Who's bringing<br>what? Sorted.",sub='Mates tap to claim. No more 12 bags of chips.',rot=1.5,
      emojis=[['🧊',0.04,0.08,210,-10],['🥗',0.86,0.07,190,12],['🍖',0.06,0.9,190,8]],stickers=[dict(t='Tap to claim 🙋',x=0.04,y=0.222,r=-6)]),

]
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        for name,slides in [('iphone',iphone),('ipad',ipad),('bonus-guest',extra)]:
            for i,s in enumerate(slides,1):
                pg=await b.new_page(viewport={'width':s['w'],'height':s['h']})
                await pg.goto('file:///tmp/market/slide.html?s='+urllib.parse.quote(json.dumps(s)))
                await pg.wait_for_timeout(700)
                await pg.screenshot(path=f"{OUT}/{name}-{i}.png")
                await pg.close()
        await b.close()
asyncio.run(main())
