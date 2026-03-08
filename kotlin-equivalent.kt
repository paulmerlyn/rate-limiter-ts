/* 
Key differences from TypeScript:

Enum values use .ms property instead of the enum type itself
mutableMapOf instead of Map
System.currentTimeMillis() instead of new Date().getTime()
suspend functions for async/await equivalents (requires kotlinx.coroutines)
if expressions instead of ternary operators
Type inference is stronger, reducing explicit type annotations
*/

import java.util.*

enum class Units2Ms(val ms: Long) {
  SECOND(1000),
  MINUTE(60 * 1000),
  HOUR(60 * 60 * 1000),
  DAY(60 * 60 * 24 * 1000),
  WEEK(60 * 60 * 24 * 7 * 1000),
  YEAR(60 * 60 * 24 * 7 * 365 * 1000)
}

class RateLimiter(val maxRequests: Int, val interval: Long, val units: Units2Ms) {
  private val userMap = mutableMapOf<Int, MutableList<Long>>()

  fun rateLimit(reqId: Int): Boolean {
    // Initialize if first request for this reqId
    if (!userMap.containsKey(reqId)) {
      userMap[reqId] = mutableListOf(System.currentTimeMillis())
      return true
    }

    // Purge stale times for this reqId
    val lengthBeforePurge = userMap[reqId]!!.size
    val isNotStaleTs: (Long) -> Boolean = { ts ->
      ts + (interval * units.ms) > System.currentTimeMillis()
    }
    val filteredRequestTimes = userMap[reqId]!!.filter(isNotStaleTs).toMutableList()
    val lengthAfterPurge = filteredRequestTimes.size
    
    if (lengthAfterPurge < lengthBeforePurge) {
      userMap[reqId] = filteredRequestTimes
    }

    // Verify if incoming request would exceed quota
    return if (lengthAfterPurge + 1 > maxRequests) {
      false
    } else {
      filteredRequestTimes.add(System.currentTimeMillis())
      userMap[reqId] = filteredRequestTimes
      true
    }
  }
}

suspend fun delay(delaySeconds: Long) {
  kotlinx.coroutines.delay(delaySeconds * 1000)
  println("delay of $delaySeconds")
}

suspend fun execute() {
  val myRL1 = RateLimiter(3, 30, Units2Ms.SECOND)
  val myRL2 = RateLimiter(1, 10, Units2Ms.SECOND)

  try {
    println("1st request for #65 after t=0 should be accepted ${myRL1.rateLimit(65)}")
    delay(5)
    println("2nd request for #65 after t=5 should be accepted ${myRL1.rateLimit(65)}")
    
    delay(10)
    println("3rd request for #65 after t=15 secs should be accepted ${myRL1.rateLimit(65)}")
    
    delay(5)
    println("4th request for #65 after 20 secs (should be rejected) ${myRL1.rateLimit(65)}")
    println("1st request for #66 after 20 secs (should be accepted) ${myRL2.rateLimit(66)}")
    
    delay(5)
    println("2nd request for #66 after 5 secs (should be rejected) ${myRL2.rateLimit(66)}")

    delay(10)
    println("5th request for #65 after 35 secs (should be accepted) ${myRL1.rateLimit(65)}")
    println("3rd request for #66 after 15 secs (should be accepted) ${myRL2.rateLimit(66)}")
  } catch (e: Exception) {
    println(e)
  }
}

suspend fun main() {
  execute()
}