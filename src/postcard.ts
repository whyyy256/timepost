import qrcode from 'qrcode-generator'

type Pen = CanvasRenderingContext2D
const paper = '#faf6eb'
const ink = '#183d3f'
const red = '#c34b36'
const sans = 'system-ui, "PingFang SC", "Microsoft YaHei", sans-serif'
const serif = '"Songti SC", "STSong", "SimSun", "Noto Serif CJK SC", serif'

function shape(ctx: Pen, path: string, color: string) {
  ctx.fillStyle = color
  ctx.fill(new Path2D(path))
}

function stamp(ctx: Pen) {
  ctx.save()
  ctx.translate(900, 160)
  ctx.rotate(0.115)
  ctx.fillStyle = red
  ctx.fillRect(-76,-93,152,186)
  ctx.fillStyle = paper
  for (const sign of [-1,1]) {
    for (let y = -85; y <= 85; y += 17) {
      ctx.beginPath()
      ctx.arc(76 * sign, y, 4.8, 0, 2 * Math.PI)
      ctx.fill()
    }
    for (let x = -68; x <= 68; x += 17) {
      ctx.beginPath()
      ctx.arc(x, 93 * sign, 4.8, 0, 2 * Math.PI)
      ctx.fill()
    }
  }
  ctx.lineWidth = 2
  ctx.strokeStyle = paper
  ctx.strokeRect(-60,-76,120,152)
  // A small hourglass cut into the postage stamp.
  ctx.lineWidth = 5
  ctx.stroke(new Path2D('M-34 -45H34 M-34 45H34 M-27 -45Q-27 -14 0 0Q27 14 27 45M27 -45Q27 -14 0 0Q-27 14 -27 45'))
  shape(ctx,'M-17 -28H17Q12 -15 0 -9Q-12 -15 -17 -28M-19 38L0 22L19 38Z',paper)
  ctx.restore()
  ctx.save()
  ctx.translate(798,210)
  ctx.rotate(-.2)
  ctx.globalAlpha = .68
  ctx.strokeStyle = ink
  ctx.lineWidth = 3
  for (const r of [68,56]) {
    ctx.beginPath()
    ctx.arc(0,0,r,0,2*Math.PI)
    ctx.stroke()
  }
  ctx.font = 'bold 18px Georgia, serif'
  ctx.textAlign = 'center'
  ctx.fillStyle = ink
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
  ctx.beginPath()
  ctx.rect(0,460,1080,510)
  ctx.clip()
  const sky = ctx.createLinearGradient(0,460,0,910)
  sky.addColorStop(0,paper)
  sky.addColorStop(1,'#f2d9b9')
  ctx.fillStyle = sky
  ctx.fillRect(0,460,1080,510)
  ctx.fillStyle = '#e98158'
  ctx.beginPath()
  ctx.arc(836,669,100,0,2*Math.PI)
  ctx.fill()
  // Overlapping ink washes, from the distant ridge to the foreground.
  const ridges = [
    ['#c5d0bf','M0 781Q125 739 207 769T437 749Q505 717 581 728C733 745 757 654 914 695Q1000 716 1080 640'],
    ['#96b4aa','M0 700C175 706 244 835 445 794S674 736 751 767S964 732 1080 698'],
    ['#588d89','M0 774Q93 767 210 833C455 964 616 716 861 795Q1012 833 1080 809'],
    ['#34696b','M0 803C129 780 248 878 395 876S598 825 732 847Q887 865 1080 764'],
    ['#1c4b50','M0 841C217 840 301 958 530 937Q706 919 793 888T1080 837'],
  ]
  for (const [color, ridge] of ridges) shape(ctx,ridge+'L1080 972H0Z',color)

  ctx.setLineDash([13,14])
  ctx.lineWidth = 3
  ctx.strokeStyle = '#96604a'
  ctx.stroke(new Path2D('M-20 627C230 865 432 553 278 565C151 576 337 810 581 606'))
  ctx.setLineDash([])
  ctx.translate(685,551)
  ctx.rotate(-.13)
  shape(ctx,'M-121 -20L121 -59L-22 18Z',red)
  shape(ctx,'M-22 18L121 -59L-66 26L-58 89Z','#8a3429')
  shape(ctx,'M-58 89L-37 38L-2 48Z','#a63e29')
  shape(ctx,'M-37 38L121 -59L15 94Z','#db583d')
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
  ctx.fillStyle = '#102e30'
  for (let row = 0; row < n; row++) {
    for (let col = 0; col < n; col++) {
      if (qr.isDark(row,col)) ctx.fillRect(x + col * step,y + row * step,step,step)
    }
  }
}

export function postcard(email: string, link: string) {
  const canvas = document.createElement('canvas')
  canvas.width = 1080
  canvas.height = 1440
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = paper
  ctx.fillRect(0,0,1080,1440)
  ctx.fillStyle = red
  ctx.font = '600 36px ' + sans
  ctx.fillText('时间邮局',84,122)
  ctx.font = 'italic 36px Georgia, serif'
  ctx.fillText('TimePost',250,122)
  stamp(ctx)
  landscape(ctx)
  ctx.fillStyle = ink
  ctx.font = '600 96px ' + serif
  ctx.fillText('给未来的我，',80,321)
  ctx.fillText('写一封信吧',80,459)
  ctx.fillStyle = red
  ctx.fillText('。',560,459)

  // Subtle paper grain stays outside the code and its quiet zone.
  const image = ctx.getImageData(0,0,1080,970)
  for (let i = 0; i < image.data.length; i += 4) {
    if (Math.random() > .18) continue
    const grain = Math.random() * 14 - 7
    for (let j = 0; j < 3; j++) image.data[i+j] += grain
  }
  ctx.putImageData(image,0,0)
  drawCode(ctx, link)
  ctx.fillStyle = red
  ctx.font = '600 48px ' + sans
  ctx.fillText('扫码给我写信',475,1129)
  ctx.fillStyle = ink
  ctx.font = '36px ' + sans
  ctx.fillText('今天寄出，拆信时间由你定。',475,1204)
  ctx.fillStyle = '#bcb6a8'
  ctx.fillRect(475,1255,515,2)
  ctx.font = '36px ' + sans
  if (ctx.measureText(email).width > 520) ctx.font = '30px ' + sans
  ctx.fillStyle = '#48615e'
  let label = email
  for (let n = Math.min(15, Math.floor(email.length / 2)); n > 0 && ctx.measureText(label).width > 520; n--) {
    label = email.slice(0,n) + '…' + email.slice(-n)
  }
  ctx.fillText(label,475,1322)
  const png = canvas.toDataURL('image/png')
  if (!png.startsWith('data:image/png;')) throw Error('PNG unavailable')
  return png
}
