package com.omnitype.ime

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.ByteArrayInputStream
import java.util.zip.ZipInputStream

class MathAndDocxTest {
    @Test
    fun mathEngineEvaluatesPrecedenceAndSqrt() {
        assertEquals(14.0, MathEngine.evaluate("2 + 3 * 4"), 1e-9)
        assertEquals(20.0, MathEngine.evaluate("(2 + 3) * sqrt(16)"), 1e-9)
    }

    @Test
    fun docxExporterProducesValidZipWithRtlSupport() {
        val bytes = DocxExporter.generateBytes(
            "Septante Test",
            listOf(ClipExportItem("Arabic", "مرحبا"))
        )
        assertEquals('P'.code.toByte(), bytes[0])
        assertEquals('K'.code.toByte(), bytes[1])

        val entries = mutableListOf<String>()
        var docXml = ""
        ZipInputStream(ByteArrayInputStream(bytes)).use { zis ->
            while (true) {
                val entry = zis.nextEntry ?: break
                entries.add(entry.name)
                if (entry.name == "word/document.xml") {
                    docXml = zis.readBytes().toString(Charsets.UTF_8)
                }
            }
        }
        assertTrue(entries.contains("[Content_Types].xml"))
        assertTrue(entries.contains("word/document.xml"))
        assertTrue(docXml.contains("<w:bidi/>"))
    }
}
