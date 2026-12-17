import qrcode from 'qrcode-generator'

type Pen = CanvasRenderingContext2D
const paper = '#ffffff'
const ink = '#182b24'
const green = '#168746'
const sans = 'system-ui, "PingFang SC", "Microsoft YaHei", sans-serif'


function shape(ctx: Pen, path: string, color: string) {
  ctx.fillStyle = color
  ctx.fill(new Path2D(path))
}

function brand(ctx: Pen) {
  // Same 49 × 34 envelope and speed lines as the site header.
  ctx.save()
  ctx.translate(80,89)
  ctx.scale(2.1,2.1)
  ctx.strokeStyle = green
  ctx.lineWidth = 2.6
  ctx.lineCap = 'round'
  ctx.stroke(new Path2D('M7 9h13M2 16h14M7 23h9'))
  ctx.transform(1,0,Math.tan(-11 * Math.PI / 180),1,0,0)
  shape(ctx,'M24 4H47Q51 4 51 8V25Q51 29 47 29H24Q20 29 20 25V8Q20 4 24 4Z',green)
  ctx.strokeStyle = paper
  ctx.lineWidth = 2.4
  ctx.stroke(new Path2D('M21 7L35 19L50 7'))
  ctx.restore()

  ctx.fillStyle = ink
  ctx.font = '700 46px ' + sans
  ctx.fillText('时间邮局',201,141)
  ctx.fillStyle = '#536974'
  ctx.font = '500 39px ' + sans
  ctx.fillText('TimePost',400,141)
}

function postmark(ctx: Pen) {
  ctx.save()
  ctx.translate(914,145)
  ctx.scale(1.16,1.16)
  ctx.rotate(-.2)
  ctx.globalAlpha = .68
  ctx.strokeStyle = green
  ctx.lineWidth = 3
  for (const r of [68,56]) {
    ctx.beginPath()
    ctx.arc(0,0,r,0,2*Math.PI)
    ctx.stroke()
  }
  ctx.font = 'bold 18px Georgia, serif'
  ctx.textAlign = 'center'
  ctx.fillStyle = green
  ctx.fillText('TIME', 0,-9)
  ctx.fillText('POST', 0,24)
  ctx.stroke(new Path2D('M-43 0H43'))
  for (let y = -23; y <= 23; y += 23) {
    ctx.beginPath()
    ctx.moveTo(-65,y)
    ctx.bezierCurveTo(-111,y+38,-131,y-40,-181,y)
    ctx.stroke()
  }
  ctx.restore()
}

function landscape(ctx: Pen) {
  ctx.save()
  // Follow the ridgeline with a shallow paper edge above the address area.
  ctx.clip(new Path2D('M0 460H1080V946C824 942 750 1016 422 983S119 937 0 954Z'))
  const sky = ctx.createLinearGradient(0,460,0,840)
  sky.addColorStop(0,paper)
  sky.addColorStop(1,'#ddf6e8')
  ctx.fillStyle = sky
  ctx.fillRect(0,460,1080,540)
  ctx.fillStyle = '#ffda87'
  ctx.beginPath()
  ctx.arc(836,669,100,0,2*Math.PI)
  ctx.fill()
  // Overlapping ink washes, from the distant ridge to the foreground.
  const ridges = [
    ['#c7edd5','M0 781Q125 739 207 769T437 749Q505 717 581 728C733 745 757 654 914 695Q1000 716 1080 640'],
    ['#98dcb8','M0 700C175 706 244 835 445 794S674 736 751 767S964 732 1080 698'],
    ['#63c392','M0 774Q93 767 210 833C455 964 616 716 861 795Q1012 833 1080 809'],
    ['#32a776','M0 803C129 780 248 878 395 876S598 825 732 847Q887 865 1080 764'],
    ['#16855e','M0 841C217 840 301 958 530 937Q706 919 793 888T1080 837'],
  ]
  for (const [color, ridge] of ridges) shape(ctx,ridge+'L1080 1000H0Z',color)

  ctx.setLineDash([13,14])
  ctx.lineWidth = 3
  ctx.strokeStyle = '#389963'
  ctx.stroke(new Path2D('M-20 627C230 865 432 553 278 565C151 576 337 810 581 606'))
  ctx.setLineDash([])
  ctx.translate(685,551)
  ctx.rotate(-.13)
  shape(ctx,'M-121 -20L121 -59L-22 18Z',green)
  shape(ctx,'M-22 18L121 -59L-66 26L-58 89Z','#11663c')
  shape(ctx,'M-58 89L-37 38L-2 48Z','#89d7ac')
  shape(ctx,'M-37 38L121 -59L15 94Z','#4db679')
  ctx.restore()
}

function drawCode(ctx: Pen, link: string) {
  const qr = qrcode(0, 'Q')
  qr.addData(link,'Byte')
  qr.make()
  const n = qr.getModuleCount()
  // Keep each module on whole pixels and leave a quiet zone of at least 4 modules.
  const step = Math.floor(400 / (n + 8))
  if (!step) throw Error('QR code too large')
  const x = Math.floor(248 - n * step / 2)
  const y = Math.floor(1205 - n * step / 2)
  for (let row = 0; row < n; row++) {
    for (let col = 0; col < n; col++) {
      if (!qr.isDark(row,col)) continue
      const finder = (row < 7 && (col < 7 || col >= n - 7)) || (col < 7 && row >= n - 7)
      ctx.fillStyle = finder ? '#106b39' : '#102e23'
      ctx.fillRect(x + col * step,y + row * step,step,step)
    }
  }
}

function divider(ctx: Pen) {
  ctx.save()
  ctx.translate(468,1205)
  ctx.strokeStyle = '#b5d3c4'
  ctx.lineWidth = 2
  ctx.setLineDash([7,9])
  ctx.stroke(new Path2D('M0 -165V-29M0 29V165'))
  ctx.setLineDash([])
  ctx.strokeStyle = green
  ctx.lineJoin = 'round'
  ctx.stroke(new Path2D('M-17 -12H17V12H-17ZM-17 -12L0 2L17 -12'))
  ctx.restore()
}

export function postcard(email: string, link: string) {
  const canvas = document.createElement('canvas')
  canvas.width = 1080
  canvas.height = 1440
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = paper
  ctx.fillRect(0,0,1080,1440)
  const wash = ctx.createLinearGradient(0,0,0,460)
  wash.addColorStop(0,'#dff7e9')
  wash.addColorStop(1,paper)
  ctx.fillStyle = wash
  ctx.fillRect(0,0,1080,460)
  brand(ctx)
  postmark(ctx)
  landscape(ctx)
  ctx.font = '700 116px ' + sans
  let x = 76
  for (const [text,color] of [['写给',ink],['未来',green],['的信。',ink]]) {
    ctx.fillStyle = color
    ctx.fillText(text,x,408)
    x += ctx.measureText(text).width
  }

  drawCode(ctx, link)
  divider(ctx)
  ctx.fillStyle = green
  ctx.font = '600 48px ' + sans
  ctx.fillText('扫码寄出时光信件',505,1129)
  ctx.fillStyle = ink
  ctx.font = '35px ' + sans
  ctx.fillText('今天寄出，拆信时间由你定。',505,1204)
  ctx.fillStyle = '#d8e7df'
  ctx.fillRect(505,1255,490,2)
  ctx.font = '36px ' + sans
  if (ctx.measureText(email).width > 490) ctx.font = '30px ' + sans
  ctx.fillStyle = '#536974'
  let label = email
  for (let n = Math.min(15, Math.floor(email.length / 2)); n > 0 && ctx.measureText(label).width > 490; n--) {
    label = email.slice(0,n) + '…' + email.slice(-n)
  }
  ctx.fillText(label,505,1322)
  const png = canvas.toDataURL('image/png')
  if (!png.startsWith('data:image/png;')) throw Error('PNG unavailable')
  return png
}
