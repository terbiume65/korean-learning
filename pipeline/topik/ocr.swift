import Foundation
import PDFKit
import Vision
import AppKit

let args = CommandLine.arguments
guard args.count >= 4 else {
    print("usage: ocr <pdf> <outdir> <langs comma separated, e.g. ko-KR,zh-Hans,en-US> [scale]")
    exit(1)
}
let pdfURL = URL(fileURLWithPath: args[1])
let outDir = URL(fileURLWithPath: args[2], isDirectory: true)
let langs = args[3].split(separator: ",").map { String($0) }
let scale: CGFloat = args.count > 4 ? CGFloat(Double(args[4]) ?? 2.0) : 2.0
try? FileManager.default.createDirectory(at: outDir, withIntermediateDirectories: true)

guard let doc = PDFDocument(url: pdfURL) else { print("cannot open pdf"); exit(2) }
for i in 0..<doc.pageCount {
    guard let page = doc.page(at: i) else { continue }
    let bounds = page.bounds(for: .mediaBox)
    let w = Int(bounds.width * scale)
    let h = Int(bounds.height * scale)
    let colorSpace = CGColorSpaceCreateDeviceRGB()
    guard let ctx = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0, space: colorSpace, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { continue }
    ctx.setFillColor(CGColor(red: 1, green: 1, blue: 1, alpha: 1))
    ctx.fill(CGRect(x: 0, y: 0, width: w, height: h))
    ctx.scaleBy(x: scale, y: scale)
    page.draw(with: .mediaBox, to: ctx)
    guard let cg = ctx.makeImage() else { continue }
    let rep = NSBitmapImageRep(cgImage: cg)
    if let jpg = rep.representation(using: .jpeg, properties: [.compressionFactor: 0.82]) {
        try? jpg.write(to: outDir.appendingPathComponent(String(format: "page-%02d.jpg", i + 1)))
    }
    let request = VNRecognizeTextRequest()
    request.recognitionLevel = .accurate
    request.recognitionLanguages = langs
    request.usesLanguageCorrection = true
    let handler = VNImageRequestHandler(cgImage: cg, options: [:])
    try? handler.perform([request])
    var lines: [String] = []
    if let obs = request.results {
        // sort top-to-bottom, then left-to-right
        let sorted = obs.sorted { a, b in
            let ay = a.boundingBox.midY; let by = b.boundingBox.midY
            if abs(ay - by) > 0.012 { return ay > by }
            return a.boundingBox.minX < b.boundingBox.minX
        }
        for o in sorted {
            if let c = o.topCandidates(1).first {
                let bb = o.boundingBox
                lines.append(String(format: "[%.2f,%.2f,%.2f,%.2f] %@", bb.minX, bb.minY, bb.width, bb.height, c.string))
            }
        }
    }
    let text = lines.joined(separator: "\n")
    try? text.write(to: outDir.appendingPathComponent(String(format: "page-%02d.txt", i + 1)), atomically: true, encoding: .utf8)
    print("page \(i+1)/\(doc.pageCount) lines=\(lines.count)")
}
