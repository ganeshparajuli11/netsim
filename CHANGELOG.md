# Changelog

Newest first. One entry per merged pull request.

## 0.12.0 (2027-01-01)

- Undo and redo for workspace edits: adding, moving and deleting devices, and adding and removing cables. Use the new Undo and Redo buttons in the tool panel, Ctrl+Z and Ctrl+Shift+Z (Cmd on a Mac), or Ctrl+Y to redo. The buttons' tooltips name the step, for example "Undo: delete Router0".
- Undoing a delete brings the device back with its configuration and its cables. Undoing an add and then redoing it keeps anything you configured in between.
- The last 100 edits are kept. A new network, an opened file or a lab starts with an empty history, and the history is not saved.
- Configuration changes (CLI commands, IP settings, names, power) are not undo steps. In a CLI, Ctrl+Z still leaves configuration mode, and in a text field it still undoes typing.
- Deleting a device while it is the first end of a half-made cable or ping now cancels that cable or ping.
- Saved files are unchanged.

## 0.11.0 (2026-11-01)

- Telnet. Type `telnet <address>` in a PC command prompt to get the command line of a router or switch in the same window. The prompt changes to the remote device's prompt, `?` help and Ctrl+Z work there, Ctrl+C stops a remote ping, and `exit` or `logout` closes the session ("[Connection to … closed by foreign host]"). `telnet <address> <port>` tries another port.
- Vty lines. `line vty 0 4` (any range from 0 to 15) takes `password <word>`, `no password`, `login`, `no login` and `transport input telnet|ssh|all|none` (or `telnet ssh`). As on real devices, the lines ask for a password by default, so a device with no vty password says "Password required, but none set" and hangs up. Three wrong passwords end the session with "% Bad passwords". Up to five sessions can be open at once. Console and aux line settings are still accepted but not enforced.
- Over Telnet, `enable` needs an enable secret or password ("% No password set" otherwise), and leaving configuration mode logs "Configured from console by vty0 (address)".
- New command: `show users` lists the console and every Telnet session, with its address and mode. `show running-config` prints the vty settings. `reload` ends Telnet sessions.
- The connection is real TCP traffic in the simulation: SYN, SYN-ACK and ACK to open it, data segments with sequence and acknowledgement numbers, FIN to close it and RST when nothing listens on the port, `transport input` doesn't allow Telnet or all five lines are busy. A SYN that gets no answer is sent again after 1 and 3 seconds; after 5 seconds the PC reports "% Connection timed out". Extended access lists can match it with `eq 23`.
- A half-open connection gives its vty line back after 10 seconds. While a remote command runs without printing anything, the router sends an empty acknowledgement every 10 seconds. If the PC hears nothing for 30 seconds while waiting, it reports the connection lost and sends a reset. Ctrl+C at the vty password prompt ends the session.
- The simulated web browser reports "refused the connection" when it asks a router or switch for a page, instead of failing.
- The packet inspector shows TCP flags and sequence numbers and a Telnet layer with the typed line or the output. Passwords appear in plain text there, with a note that Telnet does not encrypt anything. Telnet has its own colour and filter in simulation mode.
- Hosts answer a TCP connection request on a port with no service with a reset.
- Saved files keep the vty settings. Files saved by older versions open with the defaults (login on, no password, all transports).

## 0.10.0 (2026-10-31)

- Extended ping on routers. Type `ping` on its own in privileged mode and the router asks for the protocol, target address, repeat count, datagram size, timeout and whether you want extended commands; extended commands add the source address or interface and the Don't Fragment (DF) bit. Press Enter to keep the default shown in brackets. A bad answer stops the dialogue with a message, and Ctrl+C or Ctrl+Z leaves it.
- One-line router ping takes `repeat <n>`, `size <36-18024>`, `source <address|interface>`, `timeout <seconds>` and `df-bit` in any order, for example `ping 10.2.0.10 size 1500 df-bit repeat 3`. `?` lists the options that are left. The source must be one of the router's own addresses or interfaces.
- PC ping takes `-l <size>` (bytes of data, 0-65500), `-f` (set the DF bit), `-i <TTL>` and `-w <timeout in ms>`. Replies show the real byte count, and bad values say which option is wrong.
- Packet size now matters. Every Ethernet interface has a 1500-byte MTU. A bigger packet with the DF bit set can't be sent: the sending device reports it (`M` on a router, "Packet needs to be fragmented but DF set." on a PC), and a router that would have to forward it drops it and sends ICMP "fragmentation needed" (type 3, code 4) with the MTU back to the sender (RFC 1191). Without the DF bit the packet inspector explains that the packet would be split into fragments; the simulator still carries it as one packet. Echo replies keep the size and DF bit of the request.
- The packet inspector shows the total length and DF bit of echo packets, the data size of ICMP echoes, and the next-hop MTU in "fragmentation needed" messages.
- CLI: commands can describe their own keywords for `?` help.
- Saved files are unchanged.

## 0.9.0 (2026-10-30)

- Interface counters. Every port counts the frames it receives and sends, the broadcasts among them, and the frames the device dropped coming in or going out.
- Input drops are frames a device threw away on arrival: a port blocked by spanning tree, an err-disabled port, a VLAN the port does not carry, a tagged frame on an access port, a port security violation, a router interface that is down or has no subinterface for the tag, or an inbound access list deny. A host that is handed a packet for an address it doesn't own counts an input drop too. Output drops are packets an outbound access list denied or NAT could not translate. Frames addressed to another device's MAC address are ignored, as an Ethernet card would, and are not counted. The packet inspector says when a denied packet is counted as a drop.
- `show interfaces` prints the counters and when they were last cleared for each physical interface. Subinterfaces and SVIs share their port's counters, so they don't print their own.
- New command: `clear counters` (all interfaces) and `clear counters <if>` in privileged mode. `reload` starts the counters from zero too.
- The Ports tab shows In, Out and Drops (in / out) columns that update as traffic flows, plus a Clear counters button. The tab is now built with DOM calls instead of HTML strings. The table scrolls sideways on narrow screens.
- The `?` help for `counters` now just says "Clear counters", since the word is used by more than one command.
- Counters are runtime state and are not saved; saved files are unchanged.

## 0.8.0 (2026-10-29)

- Switch port security. `switchport port-security` on an access port limits which source MAC addresses it accepts. `switchport port-security maximum <n>` sets how many (1 to 132, default 1).
- Secure addresses can be learned and forgotten when the link goes down (dynamic), learned and kept in the running configuration with `switchport port-security mac-address sticky` (sticky), or typed in with `switchport port-security mac-address <mac>` (static). `no` forms remove them. An address that is secure on one port can't be used on another port in the same VLAN.
- `switchport port-security violation shutdown|restrict|protect` picks what happens to a frame from any other address. Shutdown (the default) puts the port in the err-disabled state: both ends of the cable go down and the switch end shows a red light with a dark ring. Restrict drops the frame, counts it and logs it. Protect drops it quietly. Enter `shutdown` and then `no shutdown` to bring an err-disabled port back.
- New commands: `show port-security`, `show port-security interface <if>` and `show port-security address`. `show interfaces status` says `err-disabled`, `show interfaces` says `line protocol is down (err-disabled)`, `show mac address-table` lists secure addresses as STATIC, and the Ports tab shows err-disabled ports and how many secure addresses each port has.
- The switch refuses port security on trunk ports, and a secure port can't become a trunk until port security is off.
- The packet inspector explains each learned secure address and each violation, including what the violation mode did.
- CLI: an abbreviated keyword now wins over a free-text argument, so `switchport port-security mac-address stick` means `sticky` instead of being ambiguous.
- Saved files keep port security settings, sticky and static addresses, and err-disabled ports. Files saved by older versions open with port security off.

## 0.7.0 (2026-10-28)

- Named access lists. `ip access-list standard NAME` and `ip access-list extended NAME` open the list in its own mode (`R1(config-std-nacl)#`, `R1(config-ext-nacl)#`), where you type `permit`, `deny` and `remark` lines. Apply them with `ip access-group NAME in|out`, or use one for NAT with `ip nat inside source list NAME interface <if> overload`.
- Sequence numbers. Every line of every list has one. `15 deny …` inserts a line between 10 and 20, a line without a number goes after the last one, and `no 15` removes one line. `no permit|deny …` removes the matching line. `ip access-list resequence NAME <first> <step>` renumbers a list. `ip access-list standard 10` edits numbered list 10 the same way.
- `show access-lists` shows the real sequence numbers and named lists, and takes a list name. `show running-config` prints named lists as `ip access-list` blocks, with remarks. `clear access-list counters [NAME]` clears one list or all of them.
- The packet inspector says which line of the list permitted or denied a packet, and says so when an applied list is missing or empty (both filter nothing).
- The router refuses a name that is already a list of the other type, a number in the wrong range for the type, names that don't start with a letter, and duplicate sequence numbers.
- Access list edits and `ip access-group` changes are now autosaved straight away. Before, they were only saved with the next other change.
- New lab: "Edit a named access list", where you change one line of an extended list so a guest can ping a server but not open its website.
- Saved files keep names, sequence numbers and remarks. Files saved by older versions open with their lines numbered 10, 20, 30…

## 0.6.0 (2026-10-27)

- Static NAT (RFC 3022 basic NAT). `ip nat inside source static <inside local> <inside global>` maps one inside address to one public address in both directions and for every protocol, so hosts on the internet can start conversations with an inside server. Ports and ICMP identifiers are left alone. `no ip nat inside source static …` removes a mapping.
- A static mapping wins over overload rules for the same host; other hosts keep sharing the interface address. ICMP errors about packets from a static address are translated back, so `tracert` works from the inside server. When a router sends an ICMP error about a packet whose destination NAT already rewrote, the error quotes the public address the sender used, so a sender behind another NAT can still match it.
- When the public address is in the outside interface's subnet, the router answers ARP for it on that interface. Addresses the provider routes to the router work without ARP.
- The router refuses mappings that reuse an inside or public address already mapped, use one of its own interface addresses (even on an interface that is down), or map an address to itself.
- `show ip nat translations` lists static entries (`---` for the outside addresses), `show ip nat statistics` counts them, `clear ip nat translation *` keeps them, and they appear in `show running-config`. The packet inspector explains each static translation and the ARP reply.
- New lab: "Publish a server with static NAT", where a home PC opens a website on a private server through its public address.
- Saved files keep static mappings; files saved by older versions open without any.

## 0.5.0 (2026-10-26)

- NAT overload (PAT, RFC 3022). Mark interfaces with `ip nat inside` and `ip nat outside`, then `ip nat inside source list <acl> interface <if> overload` lets every inside host the access list permits share the outside interface's address. Without `overload` the rule is stored as overload, since an interface address can only be shared.
- Flows are told apart by TCP/UDP source port or ICMP echo identifier. A host keeps its own port when it is free; otherwise it gets the next free one. Replies are only translated back when they come from the outside host and port that the flow went to. Anything else is not translated: traffic for the router's own address is handled by the router. NAT is not a firewall, so packets addressed straight to a routable inside address are still routed.
- ICMP errors about a translated packet (TTL exceeded, unreachable) are translated back, so `tracert` works from behind NAT. ICMP errors now quote the TCP/UDP ports of the packet they are about, so errors about web or DNS traffic are mapped back too. If several rules use the same interface, the first one whose access list permits the source is used.
- When an outbound ACL drops a packet after NAT, the unreachable message goes to the inside host and the new translation is not kept.
- Translations expire after being idle (ICMP 60 s, UDP 5 min, TCP 24 h). New commands: `show ip nat translations [verbose]`, `show ip nat statistics`, `clear ip nat translation *`, `clear ip nat statistics`, and the matching `no` forms. The NAT lines appear in `show running-config`.
- Inside to outside, NAT happens after routing and before the outbound ACL; outside to inside, after the inbound ACL and before routing. The packet inspector explains each translation, including when a port had to change and when a host is not permitted by the access list.
- New lab: "Share one public address", where two PCs on a private LAN reach a web server through one provider address.
- Saved files keep the NAT settings; files saved by older versions open with NAT off.

## 0.4.0 (2026-10-25)

- OSPF, part 2: routes. Each router describes its links in a router LSA, and the DR of each segment describes the segment in a network LSA. Database descriptions now carry LSA headers; missing LSAs are fetched with link-state requests (state LOADING), and changes are flooded in link-state updates that are resent every 5 s until acknowledged.
- After every change to the database, routers run Dijkstra's shortest-path-first algorithm and install `O` routes with distance 110 (so OSPF beats RIP). Equal-cost paths are both installed. Routes move to the backup path when a link fails or a neighbour goes quiet.
- Interface cost is 100 Mbit/s divided by the interface bandwidth (at least 1). New commands: `bandwidth <kbit/s>` on router interfaces (also shown in `show interfaces`), `ip ospf cost <n>` and `auto-cost reference-bandwidth <Mbit/s>`.
- New show commands: `show ip route ospf`, `show ip ospf database`, `show ip ospf interface brief`, and an OSPF section in `show ip protocols` (router ID, networks, passive interfaces, reference bandwidth, routing information sources).
- The packet inspector names all five OSPF packet types and lists the LSAs inside requests, updates and acknowledgements.
- New lab: "OSPF in one area", where OSPF picks the faster of two two-hop paths and reroutes when a link fails.
- Saved files keep the new settings; files saved by older versions open with the defaults.

## 0.3.0 (2026-10-24)

- OSPF, part 1: neighbours. `router ospf <id>`, `network <ip> <wildcard> area <n>` (the most specific statement wins), `router-id`, `passive-interface` and `log-adjacency-changes`. The router ID is the configured one, or else the highest address on an interface that is up.
- Routers send hellos every 10 s to 224.0.0.5 and move each neighbour through INIT, 2WAY, EXSTART and FULL. On a shared segment they elect a DR and BDR (priority, then router ID; a router that joins later does not take over), and DROTHERs stay in 2WAY with each other.
- Hellos must come from the same subnet and agree on area, subnet mask, hello and dead intervals. The packet inspector explains which setting does not match. Duplicate router IDs are reported on the console.
- Interface commands `ip ospf hello-interval`, `ip ospf dead-interval` (follows hello x4 unless set) and `ip ospf priority`. `clear ip ospf [<id>] process` applies a new router ID. `no log-adjacency-changes` silences the console messages.
- `show ip ospf neighbor` with state, role, dead time, address and interface. `%OSPF-5-ADJCHG` messages when a neighbour reaches or leaves FULL.
- OSPF packets have their own colour and filter in simulation mode, and the inspector shows the hello and database description fields.
- Routes from OSPF come in part 2.

## 0.2.0 (2026-10-23)

- Default and floating static routes. `ip route` now accepts a distance (1–255) after an interface as well as after a next hop (`ip route 0.0.0.0 0.0.0.0 g0/1 5`, `… g0/2 10.0.1.2 20`). A route with distance 255 stays in the config but is never installed. `no ip route` ignores the distance.
- `show ip route static|connected|rip` lists one kind of route. `show ip route <ip>` marks the default route as the candidate default path.
- The packet inspector says when a router falls back to the default route (gateway of last resort) and when a floating static route is carrying traffic.
- Several cables between the same two devices are now drawn side by side instead of on top of each other.
- New lab: "Default routes to the internet edge", with a primary and a floating backup default route and a failover check.

## 0.1.0 (2026-10-22)

- First release: routers, switches, hubs, PCs, laptops and servers; VLANs, trunks, spanning tree, static routes, RIPv2, DHCP (server and relay), DNS, HTTP and ACLs; IOS-style CLI; simulation mode with packet inspector; eight guided labs.
