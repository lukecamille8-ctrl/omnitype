package com.omnitype.ime

import kotlin.math.pow
import kotlin.math.sqrt

/**
 * Deterministic recursive-descent math parser for Septante v1 Android IME (no eval).
 */
object MathEngine {
    fun evaluate(raw: String): Double {
        val clean = raw.replace(" ", "").lowercase()
        if (clean.isEmpty()) throw IllegalArgumentException("Empty expression")
        var pos = 0

        fun peek(): Char? = if (pos < clean.length) clean[pos] else null
        fun consume(): Char = clean[pos++]

        lateinit var parseExpr: () -> Double
        lateinit var parseTerm: () -> Double
        lateinit var parsePower: () -> Double
        lateinit var parsePrimary: () -> Double

        parseExpr = {
            var left = parseTerm()
            while (peek() == '+' || peek() == '-') {
                val op = consume()
                val right = parseTerm()
                left = if (op == '+') left + right else left - right
            }
            left
        }

        parseTerm = {
            var left = parsePower()
            while (peek() == '*' || peek() == '/') {
                val op = consume()
                val right = parsePower()
                if (op == '*') left *= right
                else {
                    if (right == 0.0) throw ArithmeticException("Division by zero")
                    left /= right
                }
            }
            left
        }

        parsePower = {
            var base = parsePrimary()
            if (peek() == '^') {
                consume()
                base = base.pow(parsePower())
            }
            base
        }

        parsePrimary = {
            when {
                peek() == '-' -> {
                    consume()
                    -parsePrimary()
                }
                peek() == '(' -> {
                    consume()
                    val v = parseExpr()
                    if (peek() != ')') throw IllegalArgumentException("Missing ')'")
                    consume()
                    v
                }
                clean.startsWith("sqrt(", pos) -> {
                    pos += 5
                    val v = parseExpr()
                    if (peek() != ')') throw IllegalArgumentException("Missing ')'")
                    consume()
                    sqrt(v)
                }
                peek()?.isDigit() == true || peek() == '.' -> {
                    val start = pos
                    while (peek()?.isDigit() == true || peek() == '.') consume()
                    clean.substring(start, pos).toDouble()
                }
                else -> throw IllegalArgumentException("Unexpected char at $pos")
            }
        }

        val result = parseExpr()
        if (pos < clean.length) throw IllegalArgumentException("Unexpected trailing characters")
        return result
    }
}
