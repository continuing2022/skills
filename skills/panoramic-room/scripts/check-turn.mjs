// Pass a ready Playwright page and an unobstructed drag lane in stage-relative fractions.
// readYaw returns the actual heading in degrees. It must not change the view.
export async function checkTurn(page, {
  stage,
  readYaw,
  touch = false,
  lane = { from: 0.75, to: 0.25, y: 0.6 },
  maxDrags = 24,
  onSample,
}) {
  if (![lane.from, lane.to, lane.y].every(n => n > 0 && n < 1) || lane.from === lane.to) {
    throw new RangeError('Use distinct horizontal endpoints inside the stage')
  }
  if (!Number.isSafeInteger(maxDrags) || maxDrags < 1) throw new RangeError('Invalid maxDrags')

  async function heading() {
    const value = await readYaw()
    if (!Number.isFinite(value)) throw new Error('Expected a finite yaw in degrees')
    return value
  }

  const url = page.url()
  let previous = await heading()
  let travel = 0
  const samples = [previous]
  const session = touch ? await page.context().newCDPSession(page) : null
  try {
    for (let drag = 1; drag <= maxDrags; drag++) {
      const box = await stage.boundingBox()
      if (!box || !box.width || !box.height) throw new Error('Stage is not visible')
      const x = box.x + box.width * lane.from
      const endX = box.x + box.width * lane.to
      const y = box.y + box.height * lane.y
      if (session) {
        await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
        try {
          for (let step = 1; step <= 8; step++) {
            const nextX = x + (endX - x) * step / 8
            await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: nextX, y }] })
          }
        } finally {
          await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
        }
      } else {
        await page.mouse.move(x, y)
        await page.mouse.down()
        try {
          await page.mouse.move(endX, y, { steps: 8 })
        } finally {
          await page.mouse.up()
        }
      }

      // Let layout and heading labels catch up. Prefer reduced motion for a deterministic sweep.
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
      if (page.url() !== url) throw new Error(`Drag ${drag} changed the page URL`)
      const yaw = await heading()
      const delta = ((yaw - previous) % 360 + 540) % 360 - 180
      if (Math.abs(delta) < 0.5 || Math.abs(delta) === 180 || delta * travel < 0) {
        throw new Error(`Unexpected turn at drag ${drag}: ${previous}° to ${yaw}°. Check the input target and swipe length.`)
      }
      samples.push(yaw)
      travel += delta
      previous = yaw
      await onSample?.({ drag, yaw, travel })
      if (Math.abs(travel) >= 360) return { travel, samples }
    }
    throw new Error(`Only turned ${travel}° in ${maxDrags} drags`)
  } finally {
    await session?.detach()
  }
}
