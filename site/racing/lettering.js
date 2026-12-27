// Letter treatments from the supplied red lid. Keep the source photo private.
// The same paper run is printed at three sizes on the lid, infield and stock.
export function paperLetters(c, x, y, width) {
  const letters = 'ReALLyNaSTy'
  const turns = [-0.12, 0.09, -0.18, -0.095, 0.18, -0.03, -0.07, 0.15, -0.13, -0.21, 0.12]
  const offsets = [4, -6, 2, 3, -2, -8, -3, 0, 6, -5, 2]
  c.save()
  c.translate(x, y)
  c.scale(width / 1000, width / 1000)
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  for (let i = 0; i < letters.length; i++) {
    c.save()
    c.translate(-441 + i * 86 + (i >= 6 ? 22 : 0), offsets[i])
    c.rotate(turns[i])
    c.fillStyle = ['#fff5d7', '#ece3c9', '#fff9e8'][i % 3]
    c.beginPath()
    c.moveTo(-49, -51)
    c.lineTo(-25, -56)
    c.lineTo(6, -52)
    c.lineTo(47, -55)
    c.lineTo(49, 41)
    c.lineTo(25, 54)
    c.lineTo(-12, 50)
    c.lineTo(-38, 54)
    c.lineTo(-48, 45)
    c.closePath()
    c.shadowColor = '#230605ad'
    c.shadowOffsetY = 2
    c.shadowBlur = 3
    c.fill()
    c.shadowColor = 'transparent'
    c.font = [
      'bold 92px Georgia',
      'italic 119px Georgia',
      'bold 98px Arial',
      'bold 101px Georgia',
      '99px Georgia',
      '105px Georgia',
      'bold 92px Georgia',
      'italic 120px Georgia',
      'bold 103px Georgia',
      'bold 104px Georgia',
      'italic 108px Georgia',
    ][i]
    c.fillStyle = '#211c19'
    c.fillText(letters[i], 0, [1, 7, 10].includes(i) ? -9 : 8, 80)
    c.restore()
  }
  c.restore()
}
