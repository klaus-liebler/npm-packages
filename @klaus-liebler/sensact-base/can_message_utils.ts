
import { canmonitor, sensact } from "@generated/wsprotocol_ts/ws-protocol"
import { uint8Array2HexString } from "@klaus-liebler/commons";
import { ApplicationId } from "@generated/sensact_applicationids/applicationIds";

export function canMessage2HexString(d: canmonitor.NotifyCanMessage.Payload) {
	var s = "";
	for (let index = 0; index < d.dataLen; index++) {
		var xx = d.data.data[index].toString(16);
		if (xx.length == 1) s += "0" + xx;
		else s += xx;
	}
	return s;
}

export const  MessageTypeMask=0x1F000000;

export class cCANMessageBuilderParserOld{

    public ParseApplicationCommandMessageId(m:canmonitor.NotifyCanMessage.Payload)
    {
        var ret={destinationAppId:0, commandId:0}
        ret.destinationAppId = ((m.messageId & 0x3FF));
        ret.commandId = m.data.data[0];
        return ret;
    }

    public TraceCommandMessage(m:canmonitor.NotifyCanMessage.Payload){

        //assert that it is really a command message
        var type = (m.messageId & MessageTypeMask);
        if(type!=0){
            console.error(`There is a message with id 0x${m.messageId.toString(16)} which is not allowed`);
        }
        var dc=this.ParseApplicationCommandMessageId(m);
        var payloadLen=m.dataLen-1;
        var arr:Uint8Array= new Uint8Array(8);
        for(var i=0; i<payloadLen;i++){
            arr[i]=m.data.data[i];
        }
        var s= `Kommando ${sensact.Command[dc.commandId]} an ${ApplicationId[dc.destinationAppId]} (0x${dc.commandId.toString(16)} an 0x${dc.destinationAppId.toString(16)}), Parameter 0x${uint8Array2HexString(arr)}`
        console.log(s);
        return s;

    }
}
