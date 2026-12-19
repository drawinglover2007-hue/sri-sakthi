"""Provision the first administrator at the official hosted app. Secrets are entered privately."""
import getpass,json,urllib.request,urllib.error
from pathlib import Path
from argparse import ArgumentParser
parser=ArgumentParser()
parser.add_argument('--key-file',type=Path,required=True)
args=parser.parse_args()
url='https://sreesakthi-assessment-review.snappydecor32.chatgpt.site'
name=input('New SreeSakthi administrator username: ').strip()
password=getpass.getpass('New site password, 12–256 characters: ')
confirm=getpass.getpass('Confirm password: ')
if password!=confirm:raise SystemExit('Passwords do not match.')
payload=json.dumps(dict(name=name,password=password,confirm=confirm,setupKey=args.key_file.read_text().strip())).encode()
req=urllib.request.Request(url+'/api/setup-admin',data=payload,headers={'Content-Type':'application/json'})
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args):return None
try:
    with urllib.request.build_opener(NoRedirect).open(req,timeout=30) as response:
        if json.load(response).get('created'):print('Administrator created. Sign in at '+url+'/admin/login')
except urllib.error.HTTPError as err:
    raise SystemExit('Setup failed (HTTP '+str(err.code)+'). Check the key, username and whether setup was already completed.')
