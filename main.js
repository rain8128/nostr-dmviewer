window.onload=()=>{
    const Profiles = new Map();
    const tmp = new Map();
    let ws;
    const connect = document.getElementById("connect");
    const box = document.getElementById("box");
    connect.onclick=()=>{
        const state = document.getElementById("state");
        state.innerText = "connecting...";
        const relayUrl = document.getElementById("relay").value;
        ws = new WebSocket(relayUrl);
        ws.onopen=()=>{state.innerText = "connected";}
        ws.onclose=()=>{state.innerText = "disconnected";}
        ws.addEventListener("message", handleMessage);
    }
    const get = document.getElementById("get");
    get.onclick = sendReq;
    
    function getProfile(pubkey){
        return new Promise((resolve,reject)=>{
            if(Profiles.has(pubkey)){
                const profile = Profiles.get(pubkey);
                if(profile!=null){
                    resolve(profile);
                }else{
                    reject("not found");
                }
            }
            if(tmp.has(pubkey)){
                const et = tmp.get(pubkey);
                et.addEventListener("found",()=>resolve(Profiles.get(pubkey)));
                et.addEventListener("not found",()=>reject("not found"));
                
            }else{
                const et = new EventTarget();
                et.addEventListener("found",()=>resolve(Profiles.get(pubkey)));
                et.addEventListener("not found",()=>reject("not found"));
                tmp.set(pubkey,et);
                ws.send(JSON.stringify(["REQ","profile:"+pubkey,{kinds:[0],authors:[pubkey],limit:1}]));
            }
        })
    };

    function handleMessage(m){
        const data=JSON.parse(m.data);
        const relayUrl = m.target.url;
        switch(data[0]){
            case "EVENT":
                switch(data[2].kind){
                    case 0:    
                        Profiles.set(data[2].pubkey,JSON.parse(data[2].content));
                        if(tmp.has(data[2].pubkey)){
                            tmp.get(data[2].pubkey).dispatchEvent(new Event("found"));
                            tmp.delete(data[2].pubkey);
                        }
                        break;
                    case 4:
                        const message = makeMessage(data[2]);
                        box.prepend(message);
                        break;
                    }
                break;
            case "AUTH":
                authenticate(data[1], relayUrl);
                break;
            case "OK":
                if(data[2]){
                    sendReq();
                }
                break;
            case "EOSE":
                if(!data[1].startsWith("profile:")){return;}
                const pubkey = data[1].match(/profile:(.+)/)[1];
                if(!Profiles.has(pubkey)){
                    Profiles.set(pubkey,null);
                    tmp.get(pubkey).dispatchEvent(new Event("not found"));
                    tmp.delete(pubkey);
                }
                break;
        }     
    };

    function makeMessage(event){
        const pubkey = document.createElement("div");
        pubkey.innerText = event.pubkey;
        const content = document.createElement("div");
        content.innerText = "decrypting...";
        const message = document.createElement("div");
        message.className = "message";
        message.appendChild(pubkey);
        message.appendChild(content);
        nostr.nip04.decrypt(event.pubkey,event.content).then(text=>{
            content.innerText = text;
        },()=>{
            content.innerText = "failed to decrypt";
        });
        getProfile(event.pubkey).then(profile=>{
            pubkey.innerText = profile.name;
        });
        return message;
    };

    function authenticate(challenge, relayUrl){
        nostr.signEvent({
            kind:22242,
            tags:[
                ["relay", relayUrl],
                ["challenge", challenge]
            ],
            created_at: Math.floor(Date.now()/1000),
            content:""
        }).then(event=>{
            ws.send(
                JSON.stringify(["AUTH", event])
            );
        })
    };
    
    async function sendReq(){
        const pubkey = await nostr.getPublicKey();
        ws.send(JSON.stringify(["CLOSE","_"]))
        ws.send(JSON.stringify(["REQ","_",{"#p":[pubkey],kinds:[4],limit:10}]))
    };
}
