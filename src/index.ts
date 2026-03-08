/*
Note: I initially turned off auto-complete and auto-suggestions via:

Extensions > GitHub Copilot Chat (in left sidebar) > Settings cog > Settings (from context menu) >
search for "auto" to filter/narrow settings > 
find for Setting 'GitHub Copilot: Enable' this: "Enable or disable auto triggering of Copilot completions for specified languages. You can still trigger suggestions manually using Alt + \" >
edit the * setting from "true" to "false".

That above described change likely applied globally to all workspaces, not just this one.

When you modify settings through the extension settings panel (Settings cog → Settings), it defaults to User settings scope unless you explicitly select Workspace scope.

If you want to make it workspace-specific only, you'd need to:

1. Open your workspace settings file directly: settings.json
2. Add the setting there explicitly

To check which scope was applied, you can:

1. Command Palette → "Preferences: Open Settings (JSON)"
2. Look for "github.copilot.enable" in that file—if it's there, it's user-global

If you want to restrict the disable to just this workspace, add this to your settings.json:

"github.copilot.enable": {
  "*": false
}
*/

// Using this simple enum together with getMsFromIntervalUnits() is verbose but clear ...
enum Units {
  SECOND,
  MINUTE,
  HOUR,
  DAY,
  WEEK,
  YEAR
}

// ... but instead I adopted this more complex enum that avoids need for getMsFromIntervalUnits()
enum Units2Ms {
  SECOND = 1000,
  MINUTE = 60 * 1000,
  HOUR = 60 * 60 * 1000,
  DAY = 60 * 60 * 24 * 1000,
  WEEK = 60 * 60 * 24 * 7 * 1000,
  YEAR = 60 * 60 * 24 * 7 * 365 * 1000
}

/*
 * Each request maps a reqId to an array [reqTime1, ..., reqTimeN]
 * Before handling request, purge that array for any request times earlier than now() - interval*units
 * Allow/reject request if array.length < maxRequests
*/
class RateLimiter {
  maxRequests: number
  interval: number
  units: Units2Ms
  userMap: Map<number, number[]>

  constructor(maxRequests: number, interval: number, units: Units2Ms) {
    this.maxRequests = maxRequests
    this.interval = interval
    this.units = units
    this.userMap = new Map()
  }

  // No longer needed if you use enum Units2Ms instead of the simple enum Units
  getMsFromIntervalUnits(interval: number, units: Units) {
    switch(units) {
      case Units.SECOND:
        return interval * 1000
      case Units.MINUTE:
        return interval * 60 * 1000
      case Units.HOUR:
        return interval * 60 * 60 * 1000
      case Units.DAY:
        return interval * 60 * 60 * 24 * 1000
      case Units.WEEK:
        return interval * 60 * 60 * 24 * 7 * 1000
      case Units.YEAR:
        return interval * 60 * 60 * 24 * 7 * 365 * 1000
      default:
        throw new Error(`Unknown unit ${units}`)
    }
  }

  rateLimit(reqId: number) {
    // Initialize if first request for this reqId
    if (!this.userMap.has(reqId)) {
      this.userMap.set(reqId, [new Date().getTime()])
      return true
    }

    // Purge stale times for this reqId
    // A ts is stale if ts + interval < now()
    const lengthBeforePurge = this.userMap.get(reqId)!.length
    const isNotStaleTs: (ts: number) => boolean = (ts) =>  {
      return ts + (this.interval * this.units) > new Date().getTime() 
    }
    const filteredRequestTimes = this.userMap.get(reqId)!.filter(isNotStaleTs) // !asserts we are confident the map contains a non-empty time array for this reqId key
    const lengthAfterPurge = filteredRequestTimes.length
    if (lengthAfterPurge < lengthBeforePurge) { // we purged at least one time so repopulate map
      this.userMap.set(reqId, filteredRequestTimes)
    }

    // Verify if incoming request would exceed quota
    if (lengthAfterPurge + 1 > this.maxRequests) {
      return false
    } else {
      filteredRequestTimes.push(new Date().getTime())
      this.userMap.set(reqId, filteredRequestTimes)
      return true
    }
  }
}

const delay = (delaySeconds: number) => {
  return new Promise((resolve) => setTimeout(() => {
    console.log(`delay of ${delaySeconds}`)
    resolve(true)
  }, delaySeconds * 1000)
)}

async function execute() {
  const myRL1 = new RateLimiter(3, 30, Units2Ms.SECOND)
  const myRL2 = new RateLimiter(1, 10, Units2Ms.SECOND)

  try {
    console.log("1st request for #65  after t=0 should be accepted", myRL1.rateLimit(65))
    await delay(5)
    console.log("2nd request for #65 after t=5 should be accepted", myRL1.rateLimit(65))
    
    await delay(10)
    console.log("3rd request for #65 after t=15 secs should be accepted", myRL1.rateLimit(65))
    
    await delay(5)
    console.log("4th request for #65 after 20 secs (should be rejected)", myRL1.rateLimit(65))
    console.log("1st request for #66 after 20 secs (should be accepted)", myRL2.rateLimit(66))
    
    await delay(5)
    console.log("2nd request for #66 after 5 secs (should be rejected)", myRL2.rateLimit(66))

    await delay(10)
    console.log("5th request for #65 after 35 secs (should be accepted)", myRL1.rateLimit(65))
    console.log("3rd request for #66 after 15 secs (should be accepted)", myRL2.rateLimit(66))
  } catch (e) {
    console.log(e)
  }
}

execute()