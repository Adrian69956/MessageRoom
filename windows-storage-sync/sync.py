#!/usr/bin/env python3
"""Read-only mirror of all Supabase Storage buckets to this Windows PC."""
import json, logging, os, sys, time
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import quote
from urllib.request import Request, urlopen

BASE=Path(__file__).resolve().parent
CONFIG,STATE,LOG=BASE/"config.json",BASE/"state.json",BASE/"sync.log"
def api(url,key,method,path,payload=None,binary=False):
    body=None if payload is None else json.dumps(payload).encode()
    headers={"apikey":key,"Authorization":"Bearer "+key}
    if body is not None: headers["Content-Type"]="application/json"
    try:
        with urlopen(Request(url+path,data=body,headers=headers,method=method),timeout=90) as r:
            data=r.read()
            return data if binary else json.loads(data.decode() or "null")
    except HTTPError as e: raise RuntimeError("Supabase HTTP %s: %s"%(e.code,e.read(1000).decode("utf-8","replace")))
    except URLError as e: raise RuntimeError("Network error: "+str(e.reason))
def config():
    c=json.loads(CONFIG.read_text(encoding="utf-8"))
    url=c["supabase_url"].rstrip("/")
    key=c["service_role_key"].strip()
    root=Path(os.path.expandvars(c["local_folder"])).expanduser()
    if not url.startswith("https://") or not key: raise RuntimeError("Check Supabase URL and service_role key in config.json")
    root.mkdir(parents=True,exist_ok=True)
    return url,key,root
def safe_dest(root,bucket,path):
    dest=(root/bucket/Path(*path.split("/"))).resolve()
    base=root.resolve()
    if dest!=base and base not in dest.parents: raise RuntimeError("Unsafe object path rejected")
    return dest
def folders(url,key,bucket,prefix=""):
    offset=0
    while True:
        payload={"prefix":prefix,"limit":1000,"offset":offset,"sortBy":{"column":"name","order":"asc"}}
        items=api(url,key,"POST","/storage/v1/object/list/"+quote(bucket,safe=""),payload)
        if not isinstance(items,list): raise RuntimeError("Unexpected Storage listing for "+bucket)
        if not items: break
        for item in items:
            name=str(item.get("name",""))
            if not name or name in (".","..") or "/" in name or "\\" in name: continue
            path=prefix+"/"+name if prefix else name
            if item.get("id") is None and item.get("metadata") is None:
                yield from folders(url,key,bucket,path)
            else: yield path,item
        if len(items)<1000: break
        offset+=len(items)
def main():
    logging.basicConfig(level=logging.INFO,format="%(asctime)s %(levelname)s %(message)s",
        handlers=[logging.FileHandler(LOG,encoding="utf-8"),logging.StreamHandler(sys.stdout)])
    url,key,root=config()
    state={}
    try: state=json.loads(STATE.read_text(encoding="utf-8"))
    except (OSError,ValueError): pass
    logging.info("MessageRoom mirror started: %s",root)
    while True:
        try:
            buckets=api(url,key,"GET","/storage/v1/bucket")
            count=0
            for b in buckets:
                bucket=str(b.get("name",""))
                if not bucket: continue
                logging.info("Checking bucket %s",bucket)
                for path,meta in folders(url,key,bucket):
                    info=meta.get("metadata") or {}
                    etag=str(info.get("eTag") or info.get("etag") or "")
                    modified=str(meta.get("updated_at") or meta.get("created_at") or "")
                    fingerprint=etag or modified+":"+str(info.get("size") or "")
                    ident=bucket+"/"+path
                    dest=safe_dest(root,bucket,path)
                    if dest.exists() and state.get(ident)==fingerprint: continue
                    dest.parent.mkdir(parents=True,exist_ok=True)
                    encoded="/".join(quote(part,safe="") for part in path.split("/"))
                    data=api(url,key,"GET","/storage/v1/object/"+quote(bucket,safe="")+"/"+encoded,binary=True)
                    tmp=dest.with_name(dest.name+".mr-sync-tmp")
                    tmp.write_bytes(data); tmp.replace(dest)
                    state[ident]=fingerprint; count+=1
                    logging.info("Saved %s (%d bytes)",ident,len(data))
            tmpstate=STATE.with_suffix(".tmp")
            tmpstate.write_text(json.dumps(state,ensure_ascii=False,indent=2),encoding="utf-8")
            tmpstate.replace(STATE)
            logging.info("Sync complete. New/updated files: %d",count)
        except KeyboardInterrupt:
            logging.info("Stopped."); return
        except Exception as e: logging.error("Sync failed: %s",e)
        time.sleep(60)
if __name__=="__main__":
    main()
