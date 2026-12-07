package com.omnitype.ime

import java.io.ByteArrayOutputStream
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream

data class ClipExportItem(val title: String, val content: String)

/**
 * Pure local OOXML (.docx) ZIP package generator for Septante v1 Android.
 */
object DocxExporter {
    private fun escapeXml(s: String): String = s
        .replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
        .replace("\"", "&quot;")
        .replace("'", "&apos;")

    private fun isRtl(text: String): Boolean = text.any { it in '\u0591'..'\u07FF' || it in '\uFB1D'..'\uFEFC' }

    private fun paragraph(text: String, style: String? = null): String {
        val pPr = buildString {
            if (style != null) append("<w:pStyle w:val=\"${escapeXml(style)}\"/>")
            if (isRtl(text)) append("<w:bidi/>")
        }
        val pPrBlock = if (pPr.isNotEmpty()) "<w:pPr>$pPr</w:pPr>" else ""
        return "<w:p>$pPrBlock<w:r><w:t xml:space=\"preserve\">${escapeXml(text)}</w:t></w:r></w:p>"
    }

    fun generateBytes(docTitle: String, clips: List<ClipExportItem>): ByteArray {
        val contentTypes = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-officedocument.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>"""

        val rels = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>"""

        val body = buildString {
            append(paragraph(docTitle, "Title"))
            for (c in clips) {
                append(paragraph(c.title, "Heading1"))
                append(paragraph(c.content))
            }
        }

        val documentXml = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>$body<w:sectPr/></w:body>
</w:document>"""

        val bos = ByteArrayOutputStream()
        ZipOutputStream(bos).use { zos ->
            for ((name, xml) in listOf(
                "[Content_Types].xml" to contentTypes,
                "_rels/.rels" to rels,
                "word/document.xml" to documentXml
            )) {
                zos.putNextEntry(ZipEntry(name))
                zos.write(xml.toByteArray(Charsets.UTF_8))
                zos.closeEntry()
            }
        }
        return bos.toByteArray()
    }
}
