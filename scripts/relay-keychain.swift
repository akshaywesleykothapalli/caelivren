import Foundation
import Security
// Local macOS Keychain bridge. Secret input/output is consumed only by the parent launcher, never logged.
guard CommandLine.arguments.count == 3 else { exit(2) }
let mode = CommandLine.arguments[1], account = CommandLine.arguments[2]
guard account.range(of: "^0x[0-9a-f]{40}$", options: .regularExpression) != nil else { exit(2) }
let query: [String: Any] = [
    kSecClass as String: kSecClassGenericPassword,
    kSecAttrService as String: "Caelivren Sepolia dedicated relay v1",
    kSecAttrAccount as String: account
]
if mode == "put" {
    let key = FileHandle.standardInput.readDataToEndOfFile()
    guard let text = String(data:key,encoding:.utf8), text.range(of:"^0x[0-9a-fA-F]{64}$",options:.regularExpression) != nil else { exit(2) }
    var item=query
    item[kSecValueData as String]=key
    let result=SecItemAdd(item as CFDictionary,nil)
    if result != errSecSuccess { FileHandle.standardError.write(Data("Keychain write failed (\(result)); existing relay will not be overwritten.\n".utf8)); exit(1) }
} else if mode == "get" {
    var q=query
    q[kSecReturnData as String]=true
    q[kSecMatchLimit as String]=kSecMatchLimitOne
    var out: CFTypeRef?
    let result=SecItemCopyMatching(q as CFDictionary,&out)
    if result == errSecItemNotFound { exit(3) }
    guard result == errSecSuccess, let data=out as? Data else { FileHandle.standardError.write(Data("Keychain read failed (\(result)).\n".utf8)); exit(1) }
    FileHandle.standardOutput.write(data)
} else { exit(2) }
