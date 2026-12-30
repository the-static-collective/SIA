"""SIA printbank business-card proof. Reuses original packet_url; native QR generation via ReportLab.
Never auto-prints. The output is visibly marked PROOF on every card until field acceptance.
"""
import argparse, importlib.util, json
from pathlib import Path
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import letter
from reportlab.lib.units import inch
from reportlab.lib import colors
from reportlab.graphics.barcode.qrencoder import QRCode,QRErrorCorrectLevel
from reportlab.pdfbase.pdfmetrics import stringWidth
R=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('sia_print_packets',R/'scripts/print-packets.py')
native=importlib.util.module_from_spec(spec);spec.loader.exec_module(native)
def draw_qr(c,url,x,y,size):
    q=QRCode(None,QRErrorCorrectLevel.M);q.addData(url);q.make()
    n=q.getModuleCount();unit=size/(n+8)
    c.setFillColor(colors.white);c.rect(x,y,size,size,fill=1,stroke=0)
    c.setFillColor(colors.black)
    for i,row in enumerate(q.modules):
        for j,val in enumerate(row):
            if val:c.rect(x+(j+4)*unit,y+(n-i+3)*unit,unit,unit,fill=1,stroke=0)
    return n
def textfit(c,text,x,y,maxw,font='Helvetica-Bold',size=13,minsize=8):
    while stringWidth(text,font,size)>maxw and size>minsize:size-=.5
    if stringWidth(text,font,size)>maxw:raise ValueError('Card title exceeds safe print space')
    c.setFont(font,size);c.drawString(x,y,text)
def render(data,out):
    if data.get('schema')!='sia/print-proof-sheet/v1' or len(data['cards'])!=10:raise ValueError('Proof requires ten reserved cards')
    ids=[a['id'] for a in data['cards']]
    if len(set(ids))!=10:raise ValueError('Each physical proof copy requires distinct reserved serial')
    ca=canvas.Canvas(str(out),pagesize=letter,pageCompression=1,invariant=1);ca.setTitle('HUMKIN · Living Discography alignment proof 001')
    width,height=letter;cw,ch=3.5*inch,2*inch;left=(width-2*cw)/2;top=(height-5*ch)/2
    media=[]
    for i,a in enumerate(data['cards']):
        x=left+(i%2)*cw;y=height-top-(i//2+1)*ch;url=native.packet_url(data['base'],a['id'])
        if not a['id'].startswith('print-'):raise ValueError('Non-print serial')
        # One light border inside each physical card; no bleed, low ink.
        ca.setStrokeColor(colors.HexColor('#879388'));ca.setLineWidth(.45);ca.roundRect(x+4,y+4,cw-8,ch-8,6,stroke=1,fill=0)
        ca.setFillColor(colors.HexColor('#34483a'));ca.setFont('Helvetica-Bold',7.7);ca.drawString(x+11,y+ch-15,'HUMKIN   /   FIELD GUIDE 001')
        ca.setFillColor(colors.black);textfit(ca,a['title'],x+11,y+ch-32,cw-22,size=14)
        ca.setFont('Helvetica',8.5);ca.drawString(x+11,y+ch-44,a['family']+'  /  '+a['duration'])
        # small original seed-like icon, paired with family label
        ca.setStrokeColor(colors.HexColor('#647d53'));ca.setLineWidth(1.0);cx=x+25;cy=y+55
        ca.circle(cx,cy,12,stroke=1,fill=0);ca.line(cx,cy-7,cx,cy+7);ca.ellipse(cx,cy,cx+7,cy+6,stroke=1,fill=0);ca.ellipse(cx-7,cy-2,cx,cy+4,stroke=1,fill=0)
        ca.setFillColor(colors.HexColor('#34483a'));ca.setFont('Helvetica-Bold',7);ca.drawString(x+45,y+60,'LISTEN · KEEP · PASS ON')
        ca.setFillColor(colors.black);ca.setFont('Helvetica',7);ca.drawString(x+45,y+48,'Two companions, one edition.')
        ca.setFont('Helvetica-Bold',6.8);ca.drawString(x+11,y+27,a['id'])
        ca.setFont('Helvetica',6);ca.drawString(x+11,y+18,'humkin.abundent.org/p/  ·  add ?id=serial')
        ca.setFont('Helvetica-Bold',6.3);ca.setFillColor(colors.HexColor('#8e322d'));ca.drawString(x+11,y+9,'PROOF / RESERVED — NOT LIVE')
        qsize=.91*inch;qx=x+cw-qsize-11;qy=y+24
        n=draw_qr(ca,url,qx,qy,qsize);media.append({'serial':a['id'],'url':url,'modules':n,'quiet_zone_modules':4,'card_rect_pt':[x,y,cw,ch],'qr_rect_pt':[qx,qy,qsize,qsize]})
    # physically dimensioned test rulers outside business cards
    ca.setStrokeColor(colors.black);ca.setLineWidth(.5);ca.line(left,top-13,left+inch,top-13);ca.line(left,top-16,left,top-10);ca.line(left+inch,top-16,left+inch,top-10)
    ca.setFont('Helvetica',7);ca.setFillColor(colors.black);ca.drawString(left+inch+5,top-15,'1 INCH / PRINT AT 100% / alignment proof only')
    ca.showPage();ca.save();return media
def main():
 p=argparse.ArgumentParser();p.add_argument('sheet');p.add_argument('output');p.add_argument('--receipt');a=p.parse_args()
 data=json.loads(Path(a.sheet).read_text());out=Path(a.output)
 if out.exists():raise SystemExit('Choose new output')
 m=render(data,out)
 if a.receipt:Path(a.receipt).write_text(json.dumps({'schema':'sia/print-proof/v1','status':'ALIGNMENT_ONLY_NOT_LIVE','paper':'US Letter','cards_inches':[3.5,2],'card_count':10,'qr_payloads':m,'physical_scan':False},indent=2)+'\n')
if __name__=='__main__':main()
